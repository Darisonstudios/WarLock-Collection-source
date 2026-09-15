import { useAdminListCustomers, getAdminListCustomersQueryKey } from '@workspace/api-client-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Search, Loader2, Mail } from 'lucide-react';
import { useState, useEffect } from 'react';

export default function CustomersPage() {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 500);
    return () => clearTimeout(timer);
  }, [search]);

  const { data, isLoading } = useAdminListCustomers({
    search: debouncedSearch || undefined,
    page,
    limit: 10
  }, {
    query: { queryKey: getAdminListCustomersQueryKey({ search: debouncedSearch, page, limit: 10 }) }
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-serif text-slate-900 mb-2">Customers</h1>
          <p className="text-slate-500">View and manage customer data.</p>
        </div>
      </div>

      <div className="flex items-center space-x-2 bg-white p-2 border border-slate-200 rounded-md">
        <Search className="w-5 h-5 text-slate-400 ml-2" />
        <Input 
          placeholder="Search by name or email..." 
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
              <TableHead className="font-bold text-xs uppercase tracking-wider">Customer</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider">Contact</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider text-center">Orders</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider text-right">Total Spent</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider text-right">Joined</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="h-32 text-center">
                  <Loader2 className="w-6 h-6 animate-spin text-slate-400 mx-auto" />
                </TableCell>
              </TableRow>
            ) : !data || data.customers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-32 text-center text-slate-500">
                  No customers found.
                </TableCell>
              </TableRow>
            ) : (
              data.customers.map((customer) => (
                <TableRow key={customer.id}>
                  <TableCell className="font-medium text-slate-900">{customer.name}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2 text-sm text-slate-600">
                      <Mail className="w-3 h-3" /> {customer.email}
                    </div>
                    {customer.phone && <div className="text-xs text-slate-500 mt-1">{customer.phone}</div>}
                  </TableCell>
                  <TableCell className="text-center font-medium">{customer.orderCount || 0}</TableCell>
                  <TableCell className="text-right font-bold text-slate-900">{formatCurrency(customer.totalSpent || 0)}</TableCell>
                  <TableCell className="text-right text-sm text-slate-500">{formatDate(customer.createdAt)}</TableCell>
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
