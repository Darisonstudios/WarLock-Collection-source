import { useAdminListInventory, getAdminListInventoryQueryKey } from '@workspace/api-client-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2 } from 'lucide-react';
import { Link } from 'wouter';
import { Badge } from '@/components/ui/badge';

export default function InventoryPage() {
  const { data: items, isLoading } = useAdminListInventory({}, {
    query: { queryKey: getAdminListInventoryQueryKey({}) }
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-serif text-slate-900 mb-2">Inventory Management</h1>
          <p className="text-slate-500">Track stock levels across all products and variants.</p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-md shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead className="font-bold text-xs uppercase tracking-wider">Product</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider">SKU</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider">Variant</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider text-right">Stock</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider text-right">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="h-32 text-center">
                  <Loader2 className="w-6 h-6 animate-spin text-slate-400 mx-auto" />
                </TableCell>
              </TableRow>
            ) : !items || items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-32 text-center text-slate-500">
                  No inventory items found.
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => (
                <TableRow key={`${item.productId}-${item.variantId}`}>
                  <TableCell className="font-medium text-slate-900">
                    <Link href={`/admin/products/${item.productId}/edit`} className="hover:text-amber-600 hover:underline">
                      {item.productName}
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-slate-500">{item.sku || 'N/A'}</TableCell>
                  <TableCell>
                    <div className="text-sm">
                      {item.size && <span className="mr-2">Size: {item.size}</span>}
                      {item.color && <span>Color: {item.color}</span>}
                      {!item.size && !item.color && <span className="text-slate-400 italic">Base</span>}
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-mono font-bold text-slate-900">{item.stock}</TableCell>
                  <TableCell className="text-right">
                    {item.outOfStock ? (
                      <Badge className="bg-rose-100 text-rose-800 hover:bg-rose-100 border-none rounded-none px-2 uppercase tracking-widest text-[10px]">Out of Stock</Badge>
                    ) : item.lowStock ? (
                      <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 border-none rounded-none px-2 uppercase tracking-widest text-[10px]">Low Stock</Badge>
                    ) : (
                      <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 border-none rounded-none px-2 uppercase tracking-widest text-[10px]">In Stock</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        </div>
      </div>
    </div>
  );
}
