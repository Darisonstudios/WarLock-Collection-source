import { useAdminListOrders, getAdminListOrdersQueryKey, useAdminUpdateOrderStatus } from '@workspace/api-client-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Search, Loader2 } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

export default function OrdersPage() {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 500);
    return () => clearTimeout(timer);
  }, [search]);

  const { data, isLoading } = useAdminListOrders({
    search: debouncedSearch || undefined,
    page,
    limit: 10
  }, {
    query: { queryKey: getAdminListOrdersQueryKey({ search: debouncedSearch, page, limit: 10 }) }
  });

  const updateOrderStatus = useAdminUpdateOrderStatus();

  const handleStatusChange = (id: number, newStatus: any) => {
    updateOrderStatus.mutate({
      id,
      data: { orderStatus: newStatus }
    }, {
      onSuccess: () => {
        toast.success(`Order status updated successfully`);
        queryClient.invalidateQueries({ queryKey: getAdminListOrdersQueryKey({ search: debouncedSearch, page, limit: 10 }) });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-serif text-slate-900 mb-2">Orders</h1>
          <p className="text-slate-500">Manage and fulfill customer orders.</p>
        </div>
      </div>

      <div className="flex items-center space-x-2 bg-white p-2 border border-slate-200 rounded-md">
        <Search className="w-5 h-5 text-slate-400 ml-2" />
        <Input 
          placeholder="Search by order number or customer name..." 
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="border-0 focus-visible:ring-0 px-2"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-md shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead className="font-bold text-xs uppercase tracking-wider">Order</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider">Customer</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider">Date</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider">Total</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider">Payment</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider text-right">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="h-32 text-center">
                  <Loader2 className="w-6 h-6 animate-spin text-slate-400 mx-auto" />
                </TableCell>
              </TableRow>
            ) : !data || data.orders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-32 text-center text-slate-500">
                  No orders found.
                </TableCell>
              </TableRow>
            ) : (
              data.orders.map((order) => (
                <TableRow key={order.id}>
                  <TableCell className="font-mono text-sm font-medium">{order.orderNumber}</TableCell>
                  <TableCell>
                    <div className="font-medium text-slate-900">{order.customerName}</div>
                    <div className="text-xs text-slate-500">{order.customerEmail}</div>
                  </TableCell>
                  <TableCell className="text-slate-600 text-sm">{formatDate(order.createdAt)}</TableCell>
                  <TableCell className="font-bold text-slate-900">{formatCurrency(order.total)}</TableCell>
                  <TableCell>
                    <Badge variant={order.paymentStatus === 'paid' ? 'default' : 'secondary'} className={order.paymentStatus === 'paid' ? 'bg-emerald-100 text-emerald-800 border-none hover:bg-emerald-100' : 'bg-amber-100 text-amber-800 border-none hover:bg-amber-100'}>
                      {order.paymentStatus}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <select
                      value={order.orderStatus}
                      onChange={(e) => handleStatusChange(order.id, e.target.value)}
                      className="border border-slate-300 rounded px-2 py-1 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    >
                      <option value="pending_payment">Pending Payment</option>
                      <option value="paid">Paid</option>
                      <option value="processing">Processing</option>
                      <option value="ready_for_delivery">Ready for Delivery</option>
                      <option value="shipped">Shipped</option>
                      <option value="delivered">Delivered</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        </div>
        
        {data && data.total > data.limit && (
          <div className="p-4 border-t border-slate-200 flex items-center justify-between bg-slate-50">
            <Button 
              variant="outline" 
              size="sm"
              disabled={page === 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <span className="text-sm text-slate-500">
              Page {page} of {Math.ceil(data.total / data.limit)}
            </span>
            <Button 
              variant="outline" 
              size="sm"
              disabled={page >= Math.ceil(data.total / data.limit)}
              onClick={() => setPage(p => p + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
