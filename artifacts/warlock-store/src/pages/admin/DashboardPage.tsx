import { useAdminGetDashboard, getAdminGetDashboardQueryKey } from '@workspace/api-client-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Package, ShoppingBag, DollarSign, AlertTriangle, Clock, MessageSquare, Loader2 } from 'lucide-react';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Link } from 'wouter';
import { Badge } from '@/components/ui/badge';

export default function DashboardPage() {
  const { data: stats, isLoading } = useAdminGetDashboard({
    query: { queryKey: getAdminGetDashboardQueryKey() }
  });

  if (isLoading) return <div className="flex h-[50vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-slate-400" /></div>;
  if (!stats) return null;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold font-serif text-slate-900 mb-2">Dashboard Overview</h1>
        <p className="text-slate-500">Welcome back. Here's what's happening at WarLock today.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <Card className="rounded-md border-slate-200 shadow-sm">
          <CardContent className="p-5 flex flex-col justify-between h-full">
            <div className="flex items-center justify-between mb-4">
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Sales</p>
              <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                <DollarSign className="w-4 h-4" />
              </div>
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900">{formatCurrency(stats.totalSales)}</p>
            </div>
          </CardContent>
        </Card>
        
        <Card className="rounded-md border-slate-200 shadow-sm">
          <CardContent className="p-5 flex flex-col justify-between h-full">
            <div className="flex items-center justify-between mb-4">
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Orders</p>
              <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center">
                <ShoppingBag className="w-4 h-4" />
              </div>
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900">{stats.totalOrders}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-md border-slate-200 shadow-sm">
          <CardContent className="p-5 flex flex-col justify-between h-full">
            <div className="flex items-center justify-between mb-4">
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Pending Orders</p>
              <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900">{stats.pendingOrders}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-md border-slate-200 shadow-sm">
          <CardContent className="p-5 flex flex-col justify-between h-full">
            <div className="flex items-center justify-between mb-4">
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Paid Orders</p>
              <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center">
                <Package className="w-4 h-4" />
              </div>
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900">{stats.paidOrders}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-md border-slate-200 shadow-sm">
          <CardContent className="p-5 flex flex-col justify-between h-full">
            <div className="flex items-center justify-between mb-4">
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Products</p>
              <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center">
                <Package className="w-4 h-4" />
              </div>
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900">{stats.totalProducts}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-md border-slate-200 shadow-sm">
          <CardContent className="p-5 flex flex-col justify-between h-full">
            <div className="flex items-center justify-between mb-4">
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Low Stock</p>
              <div className="w-8 h-8 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900">{stats.lowStockCount}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold font-serif text-slate-900">Recent Orders</h2>
            <Link href="/admin/orders" className="text-sm font-medium text-amber-600 hover:text-amber-700">View All</Link>
          </div>
          
          <div className="bg-white border border-slate-200 rounded-md shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="font-bold text-xs uppercase tracking-wider">Order</TableHead>
                  <TableHead className="font-bold text-xs uppercase tracking-wider">Customer</TableHead>
                  <TableHead className="font-bold text-xs uppercase tracking-wider">Status</TableHead>
                  <TableHead className="font-bold text-xs uppercase tracking-wider">Date</TableHead>
                  <TableHead className="font-bold text-xs uppercase tracking-wider text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stats.recentOrders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-slate-500">No recent orders found</TableCell>
                  </TableRow>
                ) : (
                  stats.recentOrders.map((order) => (
                    <TableRow key={order.id}>
                      <TableCell className="font-mono text-xs">{order.orderNumber}</TableCell>
                      <TableCell>
                        <div className="font-medium">{order.customerName}</div>
                        <div className="text-xs text-slate-500">{order.customerEmail}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={order.paymentStatus === 'paid' ? 'default' : 'secondary'} className={order.paymentStatus === 'paid' ? 'bg-emerald-100 text-emerald-800 border-none' : 'bg-amber-100 text-amber-800 border-none'}>
                          {order.paymentStatus}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-slate-500">{formatDate(order.createdAt)}</TableCell>
                      <TableCell className="text-right font-bold">{formatCurrency(order.total)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold font-serif text-slate-900">Recent Messages</h2>
            <Link href="/admin/messages" className="text-sm font-medium text-amber-600 hover:text-amber-700">View All</Link>
          </div>
          
          <div className="bg-white border border-slate-200 rounded-md shadow-sm overflow-hidden flex flex-col gap-0 divide-y divide-slate-100">
            {stats.recentMessages.length === 0 ? (
              <div className="p-8 text-center text-slate-500">No recent messages</div>
            ) : (
              stats.recentMessages.map((msg) => (
                <div key={msg.id} className="p-4 hover:bg-slate-50 transition-colors">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-sm text-slate-900">{msg.name}</span>
                    <span className="text-xs text-slate-400">{new Date(msg.createdAt).toLocaleDateString()}</span>
                  </div>
                  <p className="text-sm font-medium text-slate-700 mb-2 truncate">{msg.subject}</p>
                  <p className="text-xs text-slate-500 line-clamp-2">{msg.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
