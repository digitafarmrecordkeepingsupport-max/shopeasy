import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { connectToDatabase, isMongoDBConfigured } from '../../../lib/mongodb';
import { User } from '../../../models/User';
import { Order } from '../../../models/Order';
import { AuditLog } from '../../../models/AuditLog';

export const dynamic = 'force-dynamic';

const ADMIN_EMAILS = ['qazeembasitoladimeji@gmsail.com', 'admin@shopeasy.com'];

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash?: string): boolean {
  if (!password || !storedHash || !storedHash.includes(':')) return false;
  const [salt, key] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  if (derived.length !== key.length) return false;
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(derived, 'hex'));
}

export async function GET() {
  try {
    if (!isMongoDBConfigured()) {
      return NextResponse.json({
        success: true,
        source: 'empty',
        count: 0,
        data: [],
      });
    }

    await connectToDatabase();

    const [customers, orders] = await Promise.all([
      User.find({ role: 'customer' }).select('-passwordHash').sort({ createdAt: -1 }).lean(),
      Order.find({}).lean(),
    ]);

    // Aggregate real order counts & spending by customer email
    const orderStatsByEmail = new Map<string, { count: number; spent: number }>();
    for (const o of orders as any[]) {
      const email = (o.customerEmail || o.customer_email || '').toLowerCase().trim();
      if (!email) continue;
      const prev = orderStatsByEmail.get(email) || { count: 0, spent: 0 };
      const isCancelled = (o.orderStatus || o.order_status) === 'cancelled';
      const amount = isCancelled ? 0 : Number(o.totalAmount ?? o.total ?? 0);
      orderStatsByEmail.set(email, {
        count: prev.count + 1,
        spent: prev.spent + amount,
      });
    }

    return NextResponse.json({
      success: true,
      source: 'mongodb',
      count: customers.length,
      data: customers.map((c: any) => {
        const email = (c.email || '').toLowerCase().trim();
        const stats = orderStatsByEmail.get(email) || { count: 0, spent: 0 };
        return {
          ...c,
          id: c._id.toString(),
          totalOrders: stats.count,
          totalSpent: stats.spent,
        };
      }),
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = (body.email || '').toLowerCase().trim();
    const fullName = (body.fullName || body.full_name || '').trim();
    const phoneNumber = (body.phoneNumber || body.phone_number || '').trim();
    const avatarUrl = (body.avatarUrl || body.avatar_url || '').trim();
    const password = body.password as string | undefined;
    const mode = (body.mode || 'signup') as 'signup' | 'login' | 'sync';

    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Valid email address is required' }, { status: 400 });
    }

    // Prevent customers from registering/modifying reserved admin accounts
    if (ADMIN_EMAILS.includes(email)) {
      return NextResponse.json({ error: 'Reserved administrator email cannot be used here' }, { status: 403 });
    }

    if (!isMongoDBConfigured()) {
      if (mode === 'login') {
        return NextResponse.json(
          { error: 'Database is not configured. Unable to verify account.' },
          { status: 503 }
        );
      }
      return NextResponse.json({
        success: true,
        data: {
          id: `usr-${Date.now().toString(36)}`,
          email,
          fullName: fullName || email.split('@')[0],
          phoneNumber,
          avatarUrl,
          role: 'customer',
          accountStatus: 'active',
          totalOrders: 0,
          totalSpent: 0,
          createdAt: new Date().toISOString(),
        },
      });
    }

    await connectToDatabase();

    const existing = await User.findOne({ email });

    if (mode === 'login') {
      if (!existing || existing.role !== 'customer') {
        return NextResponse.json(
          { error: 'No account found with this email. Please sign up first.' },
          { status: 401 }
        );
      }

      if (existing.accountStatus === 'suspended') {
        return NextResponse.json(
          { error: 'Your account has been suspended. Please contact ShopEasy support.' },
          { status: 403 }
        );
      }

      if (existing.accountStatus === 'inactive') {
        return NextResponse.json(
          { error: 'Your account is inactive. Please contact ShopEasy support.' },
          { status: 403 }
        );
      }

      if (!password || !verifyPassword(password, existing.passwordHash)) {
        return NextResponse.json({ error: 'Incorrect email or password.' }, { status: 401 });
      }

      return NextResponse.json({
        success: true,
        data: existing.toJSON(),
      });
    }

    if (existing) {
      if (existing.role !== 'customer') {
        return NextResponse.json({ error: 'Account cannot be modified via customer endpoint' }, { status: 403 });
      }

      if (mode === 'signup') {
        return NextResponse.json(
          { error: 'An account with this email already exists. Please log in instead.' },
          { status: 409 }
        );
      }

      if (existing.accountStatus === 'suspended') {
        return NextResponse.json(
          { error: 'Your account has been suspended. Please contact ShopEasy support.' },
          { status: 403 }
        );
      }

      let modified = false;
      if (fullName && fullName !== existing.fullName) {
        existing.fullName = fullName;
        modified = true;
      }
      if (phoneNumber && phoneNumber !== existing.phoneNumber) {
        existing.phoneNumber = phoneNumber;
        modified = true;
      }
      if (avatarUrl && avatarUrl !== existing.avatarUrl) {
        existing.avatarUrl = avatarUrl;
        modified = true;
      }
      if (modified) {
        await existing.save();
      }

      return NextResponse.json({
        success: true,
        data: existing.toJSON(),
      });
    }

    if (mode === 'sync') {
      return NextResponse.json(
        { error: 'No account found with this email. Please sign up first.' },
        { status: 404 }
      );
    }

    if (!fullName) {
      return NextResponse.json({ error: 'Full name is required' }, { status: 400 });
    }

    if (!password || password.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 });
    }

    const newCustomer = await User.create({
      email,
      fullName: fullName || email.split('@')[0],
      phoneNumber: phoneNumber || undefined,
      avatarUrl:
        avatarUrl ||
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=400&auto=format&fit=crop',
      passwordHash: password ? hashPassword(password) : undefined,
      role: 'customer',
      accountStatus: 'active',
      totalOrders: 0,
      totalSpent: 0,
    });

    return NextResponse.json(
      {
        success: true,
        data: newCustomer.toJSON(),
      },
      { status: 201 }
    );
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, email, accountStatus, fullName, phoneNumber, avatarUrl, adminEmail } = body;

    if (!id && !email) {
      return NextResponse.json({ error: 'Customer id or email is required' }, { status: 400 });
    }

    if (!isMongoDBConfigured()) {
      return NextResponse.json({ success: true, message: 'Customer updated (offline)' });
    }

    await connectToDatabase();

    const query: any = { role: 'customer' };
    if (id && /^[0-9a-fA-F]{24}$/.test(id)) {
      query._id = id;
    } else if (email) {
      query.email = email.toLowerCase().trim();
    } else {
      return NextResponse.json({ error: 'Invalid customer identifier' }, { status: 400 });
    }

    const customer = await User.findOne(query);
    if (!customer) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
    }

    const previousStatus = customer.accountStatus;

    if (accountStatus && ['active', 'inactive', 'suspended'].includes(accountStatus)) {
      customer.accountStatus = accountStatus;
    }
    if (typeof fullName === 'string' && fullName.trim()) {
      customer.fullName = fullName.trim();
    }
    if (typeof phoneNumber === 'string') {
      customer.phoneNumber = phoneNumber.trim();
    }
    if (typeof avatarUrl === 'string' && avatarUrl.trim()) {
      customer.avatarUrl = avatarUrl.trim();
    }

    await customer.save();

    if (accountStatus && accountStatus !== previousStatus) {
      await AuditLog.create({
        adminEmail: adminEmail || 'qazeembasitoladimeji@gmsail.com',
        adminName: 'Admin',
        action: 'Updated customer account status',
        entityType: 'customer',
        entityId: customer._id.toString(),
        details: `Changed ${customer.fullName} (${customer.email}) from ${previousStatus} to ${accountStatus}`,
      });
    }

    return NextResponse.json({
      success: true,
      data: customer.toJSON(),
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const email = searchParams.get('email');

    if (!id && !email) {
      return NextResponse.json({ error: 'Customer id or email is required' }, { status: 400 });
    }

    if (!isMongoDBConfigured()) {
      return NextResponse.json({ success: true });
    }

    await connectToDatabase();

    const query: any = { role: 'customer' };
    if (id && /^[0-9a-fA-F]{24}$/.test(id)) {
      query._id = id;
    } else if (email) {
      query.email = email.toLowerCase().trim();
    } else {
      return NextResponse.json({ error: 'Invalid customer identifier' }, { status: 400 });
    }

    const deleted = await User.findOneAndDelete(query);
    if (!deleted) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
