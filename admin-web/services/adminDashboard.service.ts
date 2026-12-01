import { DashboardStats, SalesDataPoint, Order, Product } from '../types';

export interface RealtimeAnalyticsPayload {
  generatedAt: string;
  stats: DashboardStats & {
    low_stock_products?: number;
    out_of_stock_products?: number;
    average_order_value?: number;
    pending_orders?: number;
    open_tickets?: number;
    total_reviews?: number;
  };
  salesData: SalesDataPoint[];
  recentOrders: Order[];
  topProducts: Array<Product & { growth?: string }>;
  orderStatusBreakdown: Array<{ status: string; count: number; percentage: number }>;
  paymentMethodBreakdown: Array<{ method: string; count: number; amount: number }>;
  categoryBreakdown: Array<{ id: string; name: string; productCount: number; totalStock: number }>;
}

export const AdminDashboardService = {
  /**
   * Fetches complete real-time store analytics from MongoDB Atlas in a single request
   */
  async getRealtimeAnalytics(period: 7 | 30 | 90 = 30): Promise<RealtimeAnalyticsPayload | null> {
    try {
      const res = await fetch(`/api/analytics?period=${period}&_t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          return {
            generatedAt: json.generatedAt || new Date().toISOString(),
            ...json.data,
          };
        }
      }
    } catch (e) {
      console.error('Error fetching real-time analytics:', e);
    }
    return null;
  },

  /**
   * Fetches real live metrics directly from MongoDB Atlas API
   */
  async getStats(): Promise<DashboardStats> {
    const live = await this.getRealtimeAnalytics(7);
    if (live?.stats) {
      return live.stats;
    }

    return {
      total_products: 0,
      total_orders: 0,
      total_customers: 0,
      total_sales: 0,
      products_growth: '0 Active',
      orders_growth: '0 Orders',
      customers_growth: '0 Registered',
      sales_growth: 'No Sales Yet',
    };
  },

  /**
   * Computes sales trend data dynamically from real orders in MongoDB Atlas
   */
  async getSalesChart(days: 7 | 30 | 90 = 7): Promise<SalesDataPoint[]> {
    const live = await this.getRealtimeAnalytics(days);
    if (live?.salesData && live.salesData.length > 0) {
      return live.salesData;
    }

    return [
      { label: 'Mon', amount: 0, orders: 0 },
      { label: 'Tue', amount: 0, orders: 0 },
      { label: 'Wed', amount: 0, orders: 0 },
      { label: 'Thu', amount: 0, orders: 0 },
      { label: 'Fri', amount: 0, orders: 0 },
      { label: 'Sat', amount: 0, orders: 0 },
      { label: 'Sun', amount: 0, orders: 0 },
    ];
  },

  /**
   * Fetches real recent orders from MongoDB Atlas
   */
  async getRecentOrders(): Promise<Order[]> {
    const live = await this.getRealtimeAnalytics(7);
    return live?.recentOrders || [];
  },

  /**
   * Fetches real top-selling products based on real order volume
   */
  async getTopSellingProducts(): Promise<Array<Product & { growth?: string }>> {
    const live = await this.getRealtimeAnalytics(7);
    return live?.topProducts || [];
  },
};
