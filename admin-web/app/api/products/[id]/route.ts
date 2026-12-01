import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase, isMongoDBConfigured } from '../../../../lib/mongodb';
import { Product } from '../../../../models/Product';
import { Category } from '../../../../models/Category';
import { AuditLog } from '../../../../models/AuditLog';
import mongoose from 'mongoose';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (isMongoDBConfigured()) {
      await connectToDatabase();
      const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { slug: id };
      const product: any = await Product.findOne(query).lean();

      if (!product || product.isActive === false) {
        return NextResponse.json(
          { error: 'This product has been deleted and is no longer available.', deleted: true },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        data: {
          ...product,
          id: product._id.toString(),
        },
      });
    }

    return NextResponse.json(
      { error: 'This product has been deleted and is no longer available.', deleted: true },
      { status: 404 }
    );
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();

    if (isMongoDBConfigured()) {
      await connectToDatabase();
      const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { slug: id };
      const updated = await Product.findOneAndUpdate(query, body, { new: true });

      if (updated) {
        return NextResponse.json({ success: true, data: updated });
      }
      return NextResponse.json({ error: 'Product not found', deleted: true }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: 'Product updated (offline)' });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (isMongoDBConfigured()) {
      await connectToDatabase();
      const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { slug: id };
      const deletedProduct = await Product.findOneAndDelete(query);

      if (!deletedProduct) {
        return NextResponse.json({ error: 'Product not found', deleted: true }, { status: 404 });
      }

      if (deletedProduct.categoryId) {
        const catFilter = mongoose.Types.ObjectId.isValid(deletedProduct.categoryId)
          ? { _id: deletedProduct.categoryId }
          : { slug: deletedProduct.categoryId };
        const activeInCategory = await Product.countDocuments({
          categoryId: deletedProduct.categoryId,
          isActive: true,
        });
        await Category.findOneAndUpdate(catFilter, { itemCount: activeInCategory });
      }

      await AuditLog.create({
        adminEmail: 'qazeembasitoladimeji@gmsail.com',
        adminName: 'Admin',
        action: 'Deleted product',
        entityType: 'product',
        entityId: id,
        details: `Deleted product "${deletedProduct.name}" (SKU: ${deletedProduct.sku})`,
      });

      return NextResponse.json({
        success: true,
        deleted: true,
        message: 'Product permanently deleted',
      });
    }

    return NextResponse.json({ success: true, deleted: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
