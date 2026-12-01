import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase, isMongoDBConfigured } from '../../../lib/mongodb';
import { Product } from '../../../models/Product';
import { Order } from '../../../models/Order';
import { User } from '../../../models/User';
import { Category } from '../../../models/Category';
import { SupportTicket } from '../../../models/SupportTicket';
import { ProductReview } from '../../../models/ProductReview';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const periodParam = parseInt(searchParams.get('period') || '30', 10);
    const period: 7 | 30 | 90 = periodParam === 7 || periodParam === 90 ? periodParam : 30;

    if (!isMongoDBConfigured()) {
      return NextResponse.json({
        success: true,
        source: 'offline',
        generatedAt: new Date().toISOString(),
        data: {
          stats: {
            total_products: 0,
            total_orders: 0,
            total_customers: 0,
            total_sales: 0,
            products_growth: '0 Active',
            orders_growth: '0 Orders',
            customers_growth: '0 Registered',
            sales_growth: '₦0',
            low_stock_products: 0,
            out_of_stock_products: 0,
            average_order_value: 0,
            pending_orders: 0,
            open_tickets: 0,
            total_reviews: 0,
          },
          salesData: [],
          recentOrders: [],
          topProducts: [],
          orderStatusBreakdown: [],
          paymentMethodBreakdown: [],
          categoryBreakdown: [],
        },
      });
    }

    await connectToDatabase();

    const [products, orders, customers, categories, openTicketsCount, reviewsCount] = await Promise.all([
      Product.find({ isActive: true }).lean(),
      Order.find({}).sort({ createdAt: -1 }).lean(),
      User.find({ role: 'customer' }).select('-passwordHash').lean(),
      Category.find({}).sort({ name: 1 }).lean(),
      SupportTicket.countDocuments({ status: { $in: ['open', 'in_progress'] } }),
      ProductReview.countDocuments({}),
    ]);

    const totalProducts = products.length;
    const lowStockProducts = products.filter(
      (p: any) => (p.stockQuantity || 0) > 0 && (p.stockQuantity || 0) <= 5
    ).length;
    const outOfStockProducts = products.filter((p: any) => (p.stockQuantity || 0) <= 0).length;

    const totalOrders = orders.length;
    const validSalesOrders = orders.filter(
      (o: any) =>
        o.orderStatus !== 'cancelled' &&
        (o.paymentStatus === 'paid' || o.orderStatus === 'delivered')
    );
    const totalSales = validSalesOrders.reduce(
      (sum: number, o: any) => sum + Number(o.totalAmount ?? o.total ?? 0),
      0
    );
    const averageOrderValue =
      validSalesOrders.length > 0 ? Math.round(totalSales / validSalesOrders.length) : 0;

    // Combine registered customers + unique order emails for exact customer count
    const uniqueCustomerEmails = new Set<string>();
    customers.forEach((c: any) => {
      if (c.email) uniqueCustomerEmails.add(String(c.email).toLowerCase().trim());
    });
    orders.forEach((o: any) => {
      if (o.customerEmail) uniqueCustomerEmails.add(String(o.customerEmail).toLowerCase().trim());
    });
    const totalCustomers = uniqueCustomerEmails.size;

    const nowMs = Date.now();
    const newCustomers30d = customers.filter((c: any) => {
      if (!c.createdAt) return false;
      return (nowMs - new Date(c.createdAt).getTime()) / (1000 * 60 * 60 * 24) <= 30;
    }).length;

    const pendingOrders = orders.filter(
      (o: any) => o.orderStatus === 'pending' || o.orderStatus === 'processing'
    ).length;

    // Sales Chart Data for 7 / 30 / 90 days
    let salesData: Array<{ label: string; amount: number; orders: number }> = [];
    if (period === 7) {
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];
        const label = dayNames[d.getDay()];

        const dayOrders = orders.filter((o: any) => {
          const orderDate = new Date(o.createdAt || nowMs).toISOString().split('T')[0];
          return orderDate === dateStr && o.orderStatus !== 'cancelled';
        });

        const dayAmount = dayOrders.reduce((sum: number, o: any) => {
          const isPaidOrDelivered = o.paymentStatus === 'paid' || o.orderStatus === 'delivered';
          return sum + (isPaidOrDelivered ? Number(o.totalAmount ?? o.total ?? 0) : 0);
        }, 0);

        salesData.push({ label, amount: dayAmount, orders: dayOrders.length });
      }
    } else if (period === 30) {
      salesData = [
        { label: 'Week 1', amount: 0, orders: 0 },
        { label: 'Week 2', amount: 0, orders: 0 },
        { label: 'Week 3', amount: 0, orders: 0 },
        { label: 'Week 4', amount: 0, orders: 0 },
      ];
      orders.forEach((o: any) => {
        if (o.orderStatus === 'cancelled') return;
        const diffDays = Math.floor((nowMs - new Date(o.createdAt || nowMs).getTime()) / (1000 * 60 * 60 * 24));
        const isPaidOrDelivered = o.paymentStatus === 'paid' || o.orderStatus === 'delivered';
        const amount = isPaidOrDelivered ? Number(o.totalAmount ?? o.total ?? 0) : 0;

        if (diffDays <= 7) {
          salesData[3].amount += amount;
          salesData[3].orders += 1;
        } else if (diffDays <= 14) {
          salesData[2].amount += amount;
          salesData[2].orders += 1;
        } else if (diffDays <= 21) {
          salesData[1].amount += amount;
          salesData[1].orders += 1;
        } else if (diffDays <= 30) {
          salesData[0].amount += amount;
          salesData[0].orders += 1;
        }
      });
    } else {
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const currentMonth = new Date().getMonth();
      salesData = [
        { label: monthNames[(currentMonth - 2 + 12) % 12], amount: 0, orders: 0 },
        { label: monthNames[(currentMonth - 1 + 12) % 12], amount: 0, orders: 0 },
        { label: monthNames[currentMonth], amount: 0, orders: 0 },
      ];
      orders.forEach((o: any) => {
        if (o.orderStatus === 'cancelled') return;
        const m = new Date(o.createdAt || nowMs).getMonth();
        const isPaidOrDelivered = o.paymentStatus === 'paid' || o.orderStatus === 'delivered';
        const amount = isPaidOrDelivered ? Number(o.totalAmount ?? o.total ?? 0) : 0;

        if (m === currentMonth) {
          salesData[2].amount += amount;
          salesData[2].orders += 1;
        } else if (m === (currentMonth - 1 + 12) % 12) {
          salesData[1].amount += amount;
          salesData[1].orders += 1;
        } else if (m === (currentMonth - 2 + 12) % 12) {
          salesData[0].amount += amount;
          salesData[0].orders += 1;
        }
      });
    }

    // Order Status Breakdown
    const statuses = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'] as const;
    const orderStatusBreakdown = statuses.map((st) => {
      const count = orders.filter((o: any) => (o.orderStatus || 'pending') === st).length;
      return {
        status: st,
        count,
        percentage: totalOrders > 0 ? Math.round((count / totalOrders) * 100) : 0,
      };
    });

    // Payment Method Breakdown
    const methods = ['paystack', 'card', 'transfer', 'cash_on_delivery'] as const;
    const paymentMethodBreakdown = methods.map((m) => {
      const matching = orders.filter((o: any) => o.paymentMethod === m && o.orderStatus !== 'cancelled');
      const amount = matching.reduce((s: number, o: any) => s + Number(o.totalAmount ?? 0), 0);
      return {
        method: m,
        count: matching.length,
        amount,
      };
    });

    // Category Breakdown from live products
    const categoryBreakdown = categories.map((c: any) => {
      const idStr = c._id.toString();
      const matching = products.filter(
        (p: any) => p.categoryId === idStr || p.categoryId === c.slug || p.categoryName === c.name
      );
      const stock = matching.reduce((s: number, p: any) => s + Number(p.stockQuantity || 0), 0);
      return {
        id: idStr,
        name: c.name,
        productCount: matching.length,
        totalStock: stock,
      };
    });

    // Top Selling Products ranked by order volume
    const salesByProdId = new Map<string, number>();
    orders.forEach((o: any) => {
      if (o.orderStatus === 'cancelled') return;
      if (Array.isArray(o.items)) {
        o.items.forEach((it: any) => {
          const pId = String(it.productId || it.product_id || '');
          if (pId) {
            salesByProdId.set(pId, (salesByProdId.get(pId) || 0) + Number(it.quantity || 1));
          }
        });
      }
    });

    const mappedProducts = products.map((p: any) => ({
      id: p._id.toString(),
      name: p.name || 'Product',
      slug: p.slug || '',
      description: p.description || '',
      category_id: p.categoryId || '',
      category_name: p.categoryName || '',
      price: Number(p.price || 0),
      original_price: p.originalPrice ? Number(p.originalPrice) : undefined,
      stock_quantity: Number(p.stockQuantity || 0),
      sku: p.sku || '',
      image_urls: Array.isArray(p.imageUrls) ? p.imageUrls : [],
      is_featured: Boolean(p.isFeatured),
      is_active: Boolean(p.isActive ?? true),
      created_at: p.createdAt || new Date().toISOString(),
    }));

    mappedProducts.sort((a, b) => (salesByProdId.get(b.id) || 0) - (salesByProdId.get(a.id) || 0));
    const topProducts = mappedProducts.slice(0, 5).map((p) => {
      const sold = salesByProdId.get(p.id) || 0;
      return {
        ...p,
        growth: sold > 0 ? `${sold} sold` : `${p.stock_quantity} in stock`,
      };
    });

    const recentOrders = orders.slice(0, 8).map((o: any) => ({
      id: o._id.toString(),
      order_number: o.orderNumber || `SE-${o._id.toString()}`,
      customer_name: o.customerName || o.deliveryAddress?.recipientName || 'Customer',
      customer_email: o.customerEmail || '',
      customer_phone: o.customerPhone || '',
      total_amount: Number(o.totalAmount ?? o.total ?? 0),
      subtotal: Number(o.subtotal || 0),
      delivery_fee: Number(o.deliveryFee || 0),
      discount: Number(o.discount || 0),
      currency: o.currency || 'NGN',
      payment_method: o.paymentMethod || 'card',
      payment_status: o.paymentStatus || 'pending',
      order_status: o.orderStatus || 'pending',
      delivery_address_snapshot: {
        recipient_name: o.deliveryAddress?.recipientName || o.customerName || 'Customer',
        phone: o.deliveryAddress?.phone || o.customerPhone || '',
        address: o.deliveryAddress?.address || '',
        city: o.deliveryAddress?.city || 'Lagos',
        state: o.deliveryAddress?.state || 'Lagos State',
      },
      items: Array.isArray(o.items)
        ? o.items.map((it: any) => ({
            id: it._id?.toString() || it.productId || '',
            order_id: o._id.toString(),
            product_name: it.productName || 'Product',
            product_image: it.productImage || '',
            unit_price: Number(it.unitPrice || 0),
            quantity: Number(it.quantity || 1),
            subtotal: Number(it.total || Number(it.unitPrice || 0) * Number(it.quantity || 1)),
          }))
        : [],
      created_at: o.createdAt || new Date().toISOString(),
    }));

    return NextResponse.json({
      success: true,
      source: 'mongodb',
      generatedAt: new Date().toISOString(),
      data: {
        stats: {
          total_products: totalProducts,
          total_orders: totalOrders,
          total_customers: totalCustomers,
          total_sales: totalSales,
          products_growth: totalProducts > 0 ? `${totalProducts} Active` : '0 Active',
          orders_growth: totalOrders > 0 ? `${pendingOrders} Pending` : '0 Orders',
          customers_growth: newCustomers30d > 0 ? `+${newCustomers30d} New (30d)` : `${totalCustomers} Total`,
          sales_growth: validSalesOrders.length > 0 ? `${validSalesOrders.length} Paid` : 'No Sales Yet',
          low_stock_products: lowStockProducts,
          out_of_stock_products: outOfStockProducts,
          average_order_value: averageOrderValue,
          pending_orders: pendingOrders,
          open_tickets: openTicketsCount,
          total_reviews: reviewsCount,
        },
        salesData,
        recentOrders,
        topProducts,
        orderStatusBreakdown,
        paymentMethodBreakdown,
        categoryBreakdown,
      },
    });
  } catch (error: any) {
    console.error('Analytics API Error:', error);
    return NextResponse.json({ error: error.message || 'Server error' }, { status: 500 });
  }
}
