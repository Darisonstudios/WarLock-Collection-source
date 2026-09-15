import { useAdminListProducts, getAdminListProductsQueryKey, useAdminUpdateProduct, useAdminDeleteProduct } from '@workspace/api-client-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { formatCurrency } from '@/lib/utils';
import { Link } from 'wouter';
import { Plus, Search, Edit, Loader2, Trash2 } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

export default function ProductsPage() {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 500);
    return () => clearTimeout(timer);
  }, [search]);

  const queryParams = { search: debouncedSearch || undefined, page, limit: 10 };
  const { data, isLoading } = useAdminListProducts(queryParams, {
    query: { queryKey: getAdminListProductsQueryKey(queryParams) }
  });

  const updateProduct = useAdminUpdateProduct();
  const deleteProduct = useAdminDeleteProduct();

  const togglePublish = (id: number, currentStatus: boolean) => {
    updateProduct.mutate(
      { id, data: { published: !currentStatus } },
      {
        onSuccess: () => {
          toast.success(`Product ${!currentStatus ? 'published' : 'unpublished'} successfully`);
          queryClient.invalidateQueries({ queryKey: getAdminListProductsQueryKey(queryParams) });
        },
        onError: (err: any) => {
          const msg = err?.data?.error || err?.message || 'Failed to update product status.';
          toast.error(msg);
        },
      }
    );
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const { id, name } = deleteTarget;
    setDeleteTarget(null);

    deleteProduct.mutate(
      { id },
      {
        onSuccess: () => {
          toast.success(`"${name}" deleted successfully`);
          queryClient.invalidateQueries({ queryKey: getAdminListProductsQueryKey(queryParams) });
        },
        onError: (err: any) => {
          const msg = err?.data?.error || err?.message || 'Failed to delete product. Please try again.';
          toast.error(msg);
        },
      }
    );
  };

  return (
    <div className="space-y-6">
      {/* Delete confirmation dialog */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <AlertDialogContent className="rounded-none border-slate-200">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-serif text-xl">Delete Product</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-600">
              Are you sure you want to delete <span className="font-semibold text-slate-900">"{deleteTarget?.name}"</span>?
              This action cannot be undone and will permanently remove the product from your store.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-none border-slate-300 text-slate-600 hover:bg-slate-50">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="rounded-none bg-red-600 hover:bg-red-700 text-white font-bold uppercase tracking-widest text-xs"
            >
              Delete Product
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-serif text-slate-900 mb-2">Products</h1>
          <p className="text-slate-500">Manage your store's inventory and catalog.</p>
        </div>
        <Link href="/admin/products/new">
          <Button className="bg-amber-600 hover:bg-amber-700 text-white rounded-none">
            <Plus className="w-4 h-4 mr-2" /> Add Product
          </Button>
        </Link>
      </div>

      <div className="flex items-center space-x-2 bg-white p-2 border border-slate-200 rounded-md">
        <Search className="w-5 h-5 text-slate-400 ml-2" />
        <Input
          placeholder="Search products..."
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
              <TableHead className="font-bold text-xs uppercase tracking-wider">Product</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider">Category</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider">Price</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider">Status</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="h-32 text-center">
                  <Loader2 className="w-6 h-6 animate-spin text-slate-400 mx-auto" />
                </TableCell>
              </TableRow>
            ) : !data || data.products.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-32 text-center text-slate-500">
                  No products found.
                </TableCell>
              </TableRow>
            ) : (
              data.products.map((product) => (
                <TableRow key={product.id} className="group">
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-slate-100 rounded-sm overflow-hidden flex-shrink-0">
                        {product.images?.[0]?.imageUrl ? (
                          <img src={product.images[0].imageUrl} alt={product.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">N/A</div>
                        )}
                      </div>
                      <div>
                        <div className="font-bold text-slate-900">{product.name}</div>
                        <div className="text-xs text-slate-500">{product.sku || 'No SKU'}</div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-slate-600">{product.categoryName || '-'}</TableCell>
                  <TableCell>
                    <div className="font-medium text-slate-900">{formatCurrency(product.price)}</div>
                    {product.salePrice && (
                      <div className="text-xs text-destructive">{formatCurrency(product.salePrice)} sale</div>
                    )}
                  </TableCell>
                  <TableCell>
                    <button
                      onClick={() => togglePublish(product.id, product.published)}
                      className={`text-xs px-2 py-1 rounded-full font-medium transition-colors ${
                        product.published
                          ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {product.published ? 'Published' : 'Draft'}
                    </button>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Link href={`/admin/products/${product.id}/edit`}>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-slate-500 hover:text-amber-600 hover:bg-amber-50"
                          title="Edit product"
                        >
                          <Edit className="w-4 h-4" />
                        </Button>
                      </Link>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50"
                        title="Delete product"
                        onClick={() => setDeleteTarget({ id: product.id, name: product.name })}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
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
