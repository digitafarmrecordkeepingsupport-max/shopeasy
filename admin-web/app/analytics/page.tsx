'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  BarChart3,
  ShoppingBag,
  ShoppingCart,
  Users,
  Box,
  TrendingUp,
  Lightbulb,
  Trophy,
  RefreshCw,
  CreditCard,
  Layers,
  AlertTriangle,
} from 'lucide-react';
import AdminSidebar from '../../components/AdminSidebar';
import AdminHeader from '../../components/AdminHeader';
import { AdminAuthService } from '../../services/adminAuth.service';
import { AdminDashboardService, RealtimeAnalyticsPayload } from '../../services/adminDashboard.service';
import { formatNaira, formatDate } from '../../lib/utils';

export default function AnalyticsPage() {
  const router = useRouter();
  const [period, setPeriod] = useState<7 | 30 | 90>(30);
  const [analytics, setAnalytics] = useState<RealtimeAnalyticsPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchAnalytics = useCallback(async (p: 7 | 30 | 90, showSpinner = false) => {
    if (showSpinner) setIsRefreshing(true);
    try {
      const payload = await AdminDashboardService.getRealtimeAnalytics(p);
      if (payload) {
        setAnalytics(payload);
      }
    } catch (e) {
      console.error('Error loading real-time analytics:', e);
    } finally {
      setIsLoading(false);
      if (showSpinner) setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const init = async () => {
      const admin = await AdminAuthService.getCurrentAdmin();
      if (!admin) {
        router.push('/admin-login');
        return;
      }
      if (!active) return;

      await fetchAnalytics(period, true);

      // Auto-sync every 10 seconds for live dashboard analytics
      intervalId = setInterval(() => {
        fetchAnalytics(period, false);
      }, 10000);
    };

    init();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchAnalytics(period, false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      if (intervalId) clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [period, fetchAnalytics, router]);

  const stats = analytics?.stats;
  const salesData = analytics?.salesData || [];
  const recentOrders = analytics?.recentOrders || [];
  const topProducts = analytics?.topProducts || [];
  const orderStatusBreakdown = analytics?.orderStatusBreakdown || [];
  const paymentMethodBreakdown = analytics?.paymentMethodBreakdown || [];
  const categoryBreakdown = analytics?.categoryBreakdown || [];

  const maxAmount = Math.max(...salesData.map((d) => d.amount), 10000);
  const lastUpdatedText = analytics?.generatedAt
    ? new Date(analytics.generatedAt).toLocaleTimeString('en-NG')
    : 'Syncing...';

  return (
    <div className="flex min-h-screen bg-[#F8F6FD]">
      <AdminSidebar />

      <div className="flex-1 flex flex-col min-w-0">
        <AdminHeader searchPlaceholder="Search analytics..." />

        <main className="p-8 space-y-7 max-w-7xl mx-auto w-full">
          {/* Top Page Header */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center space-x-3.5">
              <div className="w-12 h-12 rounded-xl bg-[#6515D5] flex items-center justify-center text-white shadow-md shadow-purple-600/20">
                <BarChart3 size={24} />
              </div>
              <div>
                <div className="flex items-center space-x-2.5">
                  <h1 className="text-2xl sm:text-3xl font-black text-[#171428] tracking-tight">
                    Live Analytics Dashboard
                  </h1>
                  <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10px] font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A] animate-pulse" />
                    <span>LIVE</span>
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#77738A] mt-0.5 font-medium">
                  Real-time sales, order fulfillment, inventory, and customer telemetry &bull; Last synced {lastUpdatedText}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => fetchAnalytics(period, true)}
                disabled={isRefreshing}
                className="flex items-center space-x-1.5 bg-white border border-[#EAE6F3] px-3.5 py-2 rounded-2xl text-xs font-bold text-[#171428] hover:bg-[#FAF8FE] shadow-sm transition"
              >
                <RefreshCw size={14} className={isRefreshing ? 'animate-spin text-[#6515D5]' : 'text-[#6515D5]'} />
                <span>Refresh</span>
              </button>

              {/* Period selector */}
              <div className="flex items-center bg-white border border-[#EAE6F3] p-1 rounded-2xl shadow-sm">
                {([7, 30, 90] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => setPeriod(p)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                      period === p ? 'bg-[#6515D5] text-white shadow-sm' : 'text-[#77738A] hover:text-[#171428]'
                    }`}
                  >
                    Last {p} Days
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 4 Primary Real-Time Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-white rounded-2xl p-5 border border-[#EAE6F3] shadow-sm flex items-center justify-between">
              <div className="flex items-center space-x-4">
                <div className="w-12 h-12 rounded-xl bg-[#6515D5] flex items-center justify-center text-white shadow-sm">
                  <ShoppingBag size={22} />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#77738A]">Total Revenue</div>
                  <div className="text-2xl font-black text-[#171428] mt-0.5">
                    {formatNaira(stats?.total_sales ?? 0)}
                  </div>
                </div>
              </div>
              <span className="text-xs font-bold text-[#16A34A]">{stats?.sales_growth || 'No Sales Yet'}</span>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-[#EAE6F3] shadow-sm flex items-center justify-between">
              <div className="flex items-center space-x-4">
                <div className="w-12 h-12 rounded-xl bg-[#0284C7] flex items-center justify-center text-white shadow-sm">
                  <ShoppingCart size={22} />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#77738A]">Total Orders</div>
                  <div className="text-2xl font-black text-[#171428] mt-0.5">
                    {stats?.total_orders ?? 0}
                  </div>
                </div>
              </div>
              <span className="text-xs font-bold text-[#0284C7]">{stats?.orders_growth || '0 Orders'}</span>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-[#EAE6F3] shadow-sm flex items-center justify-between">
              <div className="flex items-center space-x-4">
                <div className="w-12 h-12 rounded-xl bg-[#16A34A] flex items-center justify-center text-white shadow-sm">
                  <Users size={22} />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#77738A]">Registered Customers</div>
                  <div className="text-2xl font-black text-[#171428] mt-0.5">
                    {stats?.total_customers ?? 0}
                  </div>
                </div>
              </div>
              <span className="text-xs font-bold text-[#16A34A]">{stats?.customers_growth || '0 Total'}</span>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-[#EAE6F3] shadow-sm flex items-center justify-between">
              <div className="flex items-center space-x-4">
                <div className="w-12 h-12 rounded-xl bg-[#D97706] flex items-center justify-center text-white shadow-sm">
                  <Box size={22} />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#77738A]">Active Products</div>
                  <div className="text-2xl font-black text-[#171428] mt-0.5">
                    {stats?.total_products ?? 0}
                  </div>
                </div>
              </div>
              <span className="text-xs font-bold text-[#D97706]">{stats?.products_growth || '0 Active'}</span>
            </div>
          </div>

          {/* Row 2: Sales Overview Chart & Live Operational Telemetry */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
            <div className="lg:col-span-8 bg-white rounded-2xl p-6 border border-[#EAE6F3] shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center space-x-2">
                  <TrendingUp size={20} className="text-[#6515D5]" />
                  <h3 className="font-bold text-base text-[#171428]">Live Revenue Trend ({period} Days)</h3>
                </div>
                <span className="text-xs font-bold text-[#77738A]">
                  Avg. Order Value: <strong className="text-[#171428]">{formatNaira(stats?.average_order_value ?? 0)}</strong>
                </span>
              </div>

              {isLoading && !analytics ? (
                <div className="h-64 flex items-center justify-center text-xs text-[#77738A]">
                  Loading live revenue metrics...
                </div>
              ) : (
                <div className="h-64 flex items-end justify-between gap-3 pt-8 pb-2 px-4 border-b border-[#F0EBF8]">
                  {salesData.map((d, index) => {
                    const heightPercent = d.amount > 0 ? Math.max((d.amount / maxAmount) * 100, 10) : 6;
                    return (
                      <div key={index} className="flex-1 flex flex-col items-center gap-2 group relative">
                        <div className="absolute -top-10 opacity-0 group-hover:opacity-100 transition bg-[#171428] text-white text-[11px] font-bold py-1 px-2 rounded-lg pointer-events-none whitespace-nowrap z-20 shadow-md">
                          {formatNaira(d.amount)} ({d.orders} orders)
                        </div>

                        <div className="w-full max-w-[48px] bg-purple-50 hover:bg-purple-100 rounded-t-xl overflow-hidden h-48 flex items-end">
                          <div
                            style={{ height: `${heightPercent}%` }}
                            className={`w-full ${
                              d.amount > 0 ? 'bg-gradient-to-t from-[#6515D5] to-[#8B5CF6]' : 'bg-purple-200/40'
                            } rounded-t-xl transition-all duration-500`}
                          />
                        </div>

                        <span className="text-[11px] font-bold text-[#77738A]">{d.label}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-between pt-4 text-xs text-[#77738A]">
                <span>
                  Period Revenue:{' '}
                  <strong className="text-[#171428]">{formatNaira(salesData.reduce((s, d) => s + d.amount, 0))}</strong>
                </span>
                <span>
                  Period Orders:{' '}
                  <strong className="text-[#171428]">{salesData.reduce((s, d) => s + d.orders, 0)}</strong>
                </span>
              </div>
            </div>

            {/* Real-Time Store Health Insights */}
            <div className="lg:col-span-4 bg-white rounded-2xl p-6 border border-[#EAE6F3] shadow-sm flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center space-x-2 text-[#6515D5] mb-4">
                  <Lightbulb size={20} />
                  <h3 className="font-bold text-base text-[#171428]">Live Store Operations</h3>
                </div>

                <div className="space-y-3">
                  <div className="p-3.5 bg-[#F8F6FD] rounded-xl border border-purple-100 flex items-center justify-between">
                    <div>
                      <div className="text-[11px] font-bold text-[#6515D5] uppercase">Pending / Processing Orders</div>
                      <div className="text-xs text-[#524E66] mt-0.5">Awaiting dispatch</div>
                    </div>
                    <span className="text-lg font-black text-[#171428]">{stats?.pending_orders ?? 0}</span>
                  </div>

                  <div className="p-3.5 bg-[#FFFBEB] rounded-xl border border-amber-200 flex items-center justify-between">
                    <div>
                      <div className="text-[11px] font-bold text-[#D97706] uppercase flex items-center space-x-1">
                        <AlertTriangle size={12} />
                        <span>Low / Out of Stock SKUs</span>
                      </div>
                      <div className="text-xs text-[#78350F] mt-0.5">
                        {stats?.out_of_stock_products ?? 0} out of stock
                      </div>
                    </div>
                    <span className="text-lg font-black text-[#D97706]">
                      {(stats?.low_stock_products ?? 0) + (stats?.out_of_stock_products ?? 0)}
                    </span>
                  </div>

                  <div className="p-3.5 bg-[#F0FDF4] rounded-xl border border-emerald-100 flex items-center justify-between">
                    <div>
                      <div className="text-[11px] font-bold text-[#16A34A] uppercase">Open Support Tickets</div>
                      <div className="text-xs text-[#065F46] mt-0.5">
                        {stats?.total_reviews ?? 0} total product reviews
                      </div>
                    </div>
                    <span className="text-lg font-black text-[#16A34A]">{stats?.open_tickets ?? 0}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Row 3: Order Fulfillment Pipeline & Payment Method Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
            {/* Order Status Breakdown */}
            <div className="lg:col-span-6 bg-white rounded-2xl p-6 border border-[#EAE6F3] shadow-sm space-y-4">
              <div className="flex items-center space-x-2">
                <ShoppingCart size={18} className="text-[#6515D5]" />
                <h3 className="font-bold text-base text-[#171428]">Live Order Status Breakdown</h3>
              </div>

              <div className="space-y-3">
                {orderStatusBreakdown.map((item) => (
                  <div key={item.status} className="space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="capitalize text-[#171428]">{item.status}</span>
                      <span className="text-[#77738A]">
                        {item.count} ({item.percentage}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#F5F2FA] overflow-hidden">
                      <div
                        className="h-full bg-[#6515D5] rounded-full transition-all duration-500"
                        style={{ width: `${item.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Payment Channels & Active Categories */}
            <div className="lg:col-span-6 bg-white rounded-2xl p-6 border border-[#EAE6F3] shadow-sm space-y-4">
              <div className="flex items-center space-x-2">
                <CreditCard size={18} className="text-[#6515D5]" />
                <h3 className="font-bold text-base text-[#171428]">Live Payment Channels</h3>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {paymentMethodBreakdown.map((pm) => (
                  <div key={pm.method} className="p-3.5 rounded-xl bg-[#FAF8FE] border border-[#EAE6F3]">
                    <div className="text-[11px] font-bold uppercase text-[#77738A]">
                      {pm.method.replace(/_/g, ' ')}
                    </div>
                    <div className="text-lg font-black text-[#171428] mt-1">{formatNaira(pm.amount)}</div>
                    <div className="text-[11px] text-[#6515D5] font-semibold mt-0.5">{pm.count} orders</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Row 4: Top Selling Products & Recent Orders */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
            <div className="lg:col-span-5 bg-white rounded-2xl p-6 border border-[#EAE6F3] shadow-sm">
              <div className="flex items-center space-x-2 mb-4 text-[#D97706]">
                <Trophy size={20} />
                <h3 className="font-bold text-base text-[#171428]">Top Selling Products</h3>
              </div>

              {topProducts.length === 0 ? (
                <div className="text-center py-8 text-xs text-[#77738A]">
                  No active products yet. Products uploaded in the Admin Dashboard will rank here automatically.
                </div>
              ) : (
                <div className="space-y-3">
                  {topProducts.map((p) => (
                    <div key={p.id} className="flex items-center justify-between p-2.5 rounded-xl border border-[#F0EBF8]">
                      <div className="flex items-center space-x-3">
                        <img
                          src={p.image_urls[0] || 'https://via.placeholder.com/80'}
                          alt={p.name}
                          className="w-10 h-10 rounded-lg object-cover bg-purple-50"
                        />
                        <div>
                          <div className="text-sm font-bold text-[#171428] line-clamp-1">{p.name}</div>
                          <div className="text-xs font-bold text-[#6515D5]">{formatNaira(p.price)}</div>
                        </div>
                      </div>
                      <span className="text-xs font-semibold px-2 py-1 bg-purple-50 text-[#6515D5] rounded-md">
                        {p.growth || `${p.stock_quantity} in stock`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 bg-white rounded-2xl p-6 border border-[#EAE6F3] shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center space-x-2">
                  <ShoppingCart size={20} className="text-[#6515D5]" />
                  <h3 className="font-bold text-base text-[#171428]">Live Recent Orders</h3>
                </div>
              </div>

              {recentOrders.length === 0 ? (
                <div className="text-center py-8 text-xs text-[#77738A]">
                  No orders placed yet. Orders placed via the mobile app will appear here live.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#F0EBF8] text-[11px] font-bold uppercase text-[#77738A]">
                        <th className="pb-3">Order #</th>
                        <th className="pb-3">Customer</th>
                        <th className="pb-3">Amount</th>
                        <th className="pb-3">Status</th>
                        <th className="pb-3">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F5F2FA]">
                      {recentOrders.map((o) => (
                        <tr key={o.id}>
                          <td className="py-3 font-bold text-[#171428]">{o.order_number}</td>
                          <td className="py-3 text-[#171428]">{o.customer_name}</td>
                          <td className="py-3 font-bold text-[#171428]">{formatNaira(o.total_amount)}</td>
                          <td className="py-3">
                            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-purple-50 text-[#6515D5] capitalize">
                              {o.order_status}
                            </span>
                          </td>
                          <td className="py-3 text-xs text-[#77738A]">{formatDate(o.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Row 5: Live Category Stock Distribution */}
          <div className="bg-white rounded-2xl p-6 border border-[#EAE6F3] shadow-sm space-y-4">
            <div className="flex items-center space-x-2">
              <Layers size={18} className="text-[#6515D5]" />
              <h3 className="font-bold text-base text-[#171428]">Live Category Inventory Distribution</h3>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {categoryBreakdown.map((cat) => (
                <div key={cat.id} className="p-3 rounded-xl bg-[#FAF8FE] border border-[#EAE6F3]">
                  <div className="text-xs font-bold text-[#171428] truncate">{cat.name}</div>
                  <div className="text-lg font-black text-[#6515D5] mt-1">{cat.productCount}</div>
                  <div className="text-[11px] text-[#77738A]">{cat.totalStock} units in stock</div>
                </div>
              ))}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
