import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase, isMongoDBConfigured } from '../../../lib/mongodb';
import { Category } from '../../../models/Category';
import { Product } from '../../../models/Product';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    if (isMongoDBConfigured()) {
      await connectToDatabase();
      const [categories, activeProducts] = await Promise.all([
        Category.find().sort({ displayOrder: 1, name: 1 }).lean(),
        Product.find({ isActive: true }).select('categoryId categoryName').lean(),
      ]);

      // Count real active products per category dynamically
      const countByCat = new Map<string, number>();
      for (const p of activeProducts as any[]) {
        if (p.categoryId) {
          const key = String(p.categoryId);
          countByCat.set(key, (countByCat.get(key) || 0) + 1);
        }
      }

      return NextResponse.json({
        success: true,
        source: 'mongodb',
        count: categories.length,
        data: categories.map((c: any) => {
          const idStr = c._id.toString();
          const realCount = (countByCat.get(idStr) || 0) + (c.slug ? countByCat.get(c.slug) || 0 : 0);
          return {
            ...c,
            id: idStr,
            itemCount: realCount,
          };
        }),
      });
    }

    return NextResponse.json({
      success: true,
      source: 'empty',
      count: 0,
      data: [],
    });
  } catch (error: any) {
    console.error('Categories API GET Error:', error);
    return NextResponse.json({ error: error.message || 'Server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    if (isMongoDBConfigured()) {
      await connectToDatabase();
      const slug =
        body.slug ||
        body.name?.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '') ||
        'category';

      const newCategory = await Category.create({
        ...body,
        slug,
        itemCount: 0,
      });

      return NextResponse.json({
        success: true,
        data: newCategory,
      });
    }

    return NextResponse.json({
      success: true,
      data: { ...body, id: 'cat-' + Date.now().toString(36), itemCount: 0 },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to create category' }, { status: 500 });
  }
}
