import { useState, useEffect, useRef, useCallback } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useAdminGetProduct, getAdminGetProductQueryKey, getAdminListProductsQueryKey, useAdminCreateProduct, useAdminUpdateProduct, useListCategories, getListCategoriesQueryKey } from '@workspace/api-client-react';
import { useParams, useLocation, Link } from 'wouter';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Loader2, ArrowLeft, Plus, Trash2, Upload, X, ImageIcon, GripVertical } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';

// ─── Types ───────────────────────────────────────────────────────────────────

interface UploadedImage {
  /** Stable local key used as React key — never changes once assigned */
  localId: string;
  /** The path stored in the DB: /api/storage/objects/uploads/<uuid> */
  imageUrl: string;
  /** Local blob URL for preview before / after upload */
  previewUrl: string;
  altText?: string;
  uploading: boolean;
  error?: string;
}

// ─── Schema ──────────────────────────────────────────────────────────────────

const formSchema = z.object({
  name: z.string().min(2, 'Required'),
  description: z.string().optional(),
  categoryId: z.coerce.number().optional(),
  price: z.coerce.number().min(0),
  salePrice: z.coerce.number().optional(),
  sku: z.string().optional(),
  featured: z.boolean().default(false),
  newArrival: z.boolean().default(false),
  onSale: z.boolean().default(false),
  published: z.boolean().default(true),
  variants: z.array(z.object({
    id: z.number().optional(),
    size: z.string().optional(),
    color: z.string().optional(),
    sku: z.string().optional(),
    stock: z.coerce.number().min(0),
    priceOverride: z.coerce.number().optional()
  })).optional()
});

// ─── Upload helper ────────────────────────────────────────────────────────────

type UploadAuthorization = {
  uploadToken: string;
  uploadUrl: string;
  objectPath: string;
};

async function requestUploadAuthorization(file: File): Promise<UploadAuthorization> {
  const res = await fetch('/api/storage/uploads/authorize', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: file.name,
      size: file.size,
      contentType: file.type,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Failed to authorize image upload: ${res.status} ${text}`);
  }

  return res.json() as Promise<UploadAuthorization>;
}

async function uploadToWorker(
  uploadUrl: string,
  uploadToken: string,
  file: File,
): Promise<void> {
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': file.type,
      'X-Upload-Token': uploadToken,
    },
    body: file,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Image upload failed: ${res.status} ${text}`);
  }
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function ProductFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEditing = !!id && id !== 'new';
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();

  // Image state
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Track drag-to-reorder
  const dragIndexRef = useRef<number | null>(null);

  const { data: categories } = useListCategories({ query: { queryKey: getListCategoriesQueryKey() } });

  const { data: product, isLoading: isLoadingProduct } = useAdminGetProduct(Number(id), {
    query: {
      queryKey: getAdminGetProductQueryKey(Number(id)),
      enabled: isEditing,
      retry: false,
    }
  });

  const createProduct = useAdminCreateProduct();
  const updateProduct = useAdminUpdateProduct();

  const { register, control, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      published: true,
      variants: [{ stock: 0 }]
    }
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "variants"
  });

  // Populate form + images when editing
  useEffect(() => {
    if (product && isEditing) {
      reset({
        name: product.name,
        description: product.description || '',
        categoryId: product.categoryId || undefined,
        price: product.price,
        salePrice: product.salePrice || undefined,
        sku: product.sku || '',
        featured: product.featured,
        newArrival: product.newArrival,
        onSale: product.onSale,
        published: product.published,
        variants: product.variants?.length
          ? product.variants.map((variant) => ({
              ...variant,
              color: variant.color ?? undefined,
              size: variant.size ?? undefined,
              sku: variant.sku ?? undefined,
              priceOverride: variant.priceOverride ?? undefined,
            }))
          : [{ stock: 0 }]
      });

      // Populate existing images
      if (product.images && product.images.length > 0) {
        const existing: UploadedImage[] = product.images.map((img: any, i: number) => ({
          localId: `existing-${img.id ?? i}`,
          imageUrl: img.imageUrl,
          previewUrl: img.imageUrl,
          altText: img.altText || '',
          uploading: false,
        }));
        setImages(existing);
      }
    }
  }, [product, isEditing, reset]);

  // ── Upload logic ──────────────────────────────────────────────────────────

  const uploadFiles = useCallback(async (files: FileList | File[]) => {
    const fileArray = Array.from(files).filter(f => f.type.startsWith('image/'));
    if (fileArray.length === 0) {
      toast.error('Please select image files only (JPG, PNG, WEBP, etc.)');
      return;
    }

    // Create placeholder entries immediately so the user sees them
    const placeholders: UploadedImage[] = fileArray.map(file => ({
      localId: `upload-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      imageUrl: '',
      previewUrl: URL.createObjectURL(file),
      uploading: true,
    }));

    setImages(prev => [...prev, ...placeholders]);

    // Upload each file concurrently
    await Promise.all(
      fileArray.map(async (file, i) => {
        const placeholder = placeholders[i];
        try {
          const { uploadToken, uploadUrl, objectPath } =
            await requestUploadAuthorization(file);
          await uploadToWorker(uploadUrl, uploadToken, file);

          // Convert objectPath (/objects/uploads/<uuid>) → browser-accessible URL
          const imageUrl = `/api/storage${objectPath}`;

          setImages(prev =>
            prev.map(img =>
              img.localId === placeholder.localId
                ? { ...img, imageUrl, previewUrl: img.previewUrl, uploading: false }
                : img
            )
          );
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Upload failed';
          setImages(prev =>
            prev.map(img =>
              img.localId === placeholder.localId
                ? { ...img, uploading: false, error: message }
                : img
            )
          );
          toast.error(`Failed to upload ${file.name}: ${message}`);
        }
      })
    );
  }, []);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) {
      uploadFiles(e.target.files);
      // Reset so the same file can be selected again
      e.target.value = '';
    }
  };

  const handleDropZoneDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files.length) uploadFiles(e.dataTransfer.files);
  };

  // ── Reorder via drag ──────────────────────────────────────────────────────

  const handleDragStart = (index: number) => { dragIndexRef.current = index; };
  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    const from = dragIndexRef.current;
    if (from === null || from === index) return;
    setImages(prev => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(index, 0, moved);
      return next;
    });
    dragIndexRef.current = index;
  };
  const handleDragEnd = () => { dragIndexRef.current = null; };

  // ── Remove ────────────────────────────────────────────────────────────────

  const removeImage = (localId: string) => {
    setImages(prev => {
      const img = prev.find(i => i.localId === localId);
      if (img?.previewUrl.startsWith('blob:')) URL.revokeObjectURL(img.previewUrl);
      return prev.filter(i => i.localId !== localId);
    });
  };

  // ── Submit ────────────────────────────────────────────────────────────────

  const onSubmit = (data: z.infer<typeof formSchema>) => {
    // Block submit if any image is still uploading
    const stillUploading = images.some(img => img.uploading);
    if (stillUploading) {
      toast.error('Please wait for all images to finish uploading.');
      return;
    }

    const cleanImages = images
      .filter(img => img.imageUrl && !img.error)
      .map((img, idx) => ({
        imageUrl: img.imageUrl,
        altText: img.altText || null,
        sortOrder: idx,
      }));

    const cleanData = {
      ...data,
      salePrice: data.salePrice || null,
      images: cleanImages,
      variants: data.variants?.map(v => ({
        ...v,
        size: v.size || null,
        color: v.color || null,
        sku: v.sku || null,
        priceOverride: v.priceOverride || null,
      }))
    };

    if (isEditing) {
      updateProduct.mutate({ id: Number(id), data: cleanData as any }, {
        onSuccess: () => {
          toast.success('Product updated successfully');
          queryClient.invalidateQueries({ queryKey: getAdminListProductsQueryKey() });
          setLocation('/admin/products');
        },
        onError: (err: any) => {
          const msg = err?.data?.error || err?.message || 'Failed to update product. Please try again.';
          toast.error(msg);
        }
      });
    } else {
      createProduct.mutate({ data: cleanData as any }, {
        onSuccess: () => {
          toast.success('Product created successfully');
          queryClient.invalidateQueries({ queryKey: getAdminListProductsQueryKey() });
          setLocation('/admin/products');
        },
        onError: (err: any) => {
          const msg = err?.data?.error || err?.message || 'Failed to create product. Please try again.';
          toast.error(msg);
        }
      });
    }
  };

  if (isEditing && isLoadingProduct) return <div className="flex h-[50vh] items-center justify-center"><Loader2 className="w-8 h-8 animate-spin" /></div>;

  const pendingUploads = images.filter(img => img.uploading).length;

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-24">
      <div className="flex items-center gap-4">
        <Link href="/admin/products" className="text-slate-400 hover:text-slate-900">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-3xl font-bold font-serif text-slate-900">{isEditing ? 'Edit Product' : 'Add New Product'}</h1>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
        {/* ── Basic Details ── */}
        <div className="bg-white border border-slate-200 p-8 rounded-md shadow-sm space-y-8">
          <h3 className="text-xl font-bold border-b border-slate-200 pb-4 font-serif">Basic Details</h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-2 md:col-span-2">
              <Label className="font-bold text-xs uppercase tracking-wider text-slate-700">Product Name *</Label>
              <Input {...register('name')} className="rounded-none border-slate-300 h-12" />
              {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
            </div>

            <div className="space-y-2 md:col-span-2">
              <Label className="font-bold text-xs uppercase tracking-wider text-slate-700">Description</Label>
              <Textarea {...register('description')} className="rounded-none border-slate-300 min-h-[150px] p-4" />
            </div>

            <div className="space-y-2">
              <Label className="font-bold text-xs uppercase tracking-wider text-slate-700">Category</Label>
              <select {...register('categoryId')} className="w-full h-12 border border-slate-300 rounded-none px-4 text-sm focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white">
                <option value="">No Category</option>
                {categories?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>

            <div className="space-y-2">
              <Label className="font-bold text-xs uppercase tracking-wider text-slate-700">Global SKU</Label>
              <Input {...register('sku')} className="rounded-none border-slate-300 h-12" />
            </div>

            <div className="space-y-2">
              <Label className="font-bold text-xs uppercase tracking-wider text-slate-700">Regular Price (₵) *</Label>
              <Input type="number" step="0.01" {...register('price')} className="rounded-none border-slate-300 h-12" />
            </div>

            <div className="space-y-2">
              <Label className="font-bold text-xs uppercase tracking-wider text-slate-700">Sale Price (₵)</Label>
              <Input type="number" step="0.01" {...register('salePrice')} className="rounded-none border-slate-300 h-12" />
            </div>
          </div>

          <div className="pt-6 border-t border-slate-100 flex flex-wrap gap-8">
            <label className="flex items-center gap-3 text-sm font-bold tracking-widest uppercase cursor-pointer">
              <input type="checkbox" {...register('published')} className="w-5 h-5 rounded-none text-amber-600 focus:ring-amber-500 border-slate-300" /> Published
            </label>
            <label className="flex items-center gap-3 text-sm font-bold tracking-widest uppercase cursor-pointer">
              <input type="checkbox" {...register('featured')} className="w-5 h-5 rounded-none text-amber-600 focus:ring-amber-500 border-slate-300" /> Featured
            </label>
            <label className="flex items-center gap-3 text-sm font-bold tracking-widest uppercase cursor-pointer">
              <input type="checkbox" {...register('newArrival')} className="w-5 h-5 rounded-none text-amber-600 focus:ring-amber-500 border-slate-300" /> New Arrival
            </label>
            <label className="flex items-center gap-3 text-sm font-bold tracking-widest uppercase cursor-pointer">
              <input type="checkbox" {...register('onSale')} className="w-5 h-5 rounded-none text-amber-600 focus:ring-amber-500 border-slate-300" /> On Sale
            </label>
          </div>
        </div>

        {/* ── Product Images ── */}
        <div className="bg-white border border-slate-200 p-8 rounded-md shadow-sm space-y-6">
          <div className="flex justify-between items-center border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-xl font-bold font-serif">Product Images</h3>
              <p className="text-xs text-slate-500 mt-1 uppercase tracking-wider">First image is used as the primary photo. Drag to reorder.</p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-none font-bold uppercase tracking-widest text-xs"
            >
              <Upload className="w-4 h-4 mr-2" /> Add Images
            </Button>
          </div>

          {/* Hidden file input */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp"
            multiple
            className="hidden"
            onChange={handleFileInputChange}
          />

          {/* Drop zone */}
          <div
            onDragOver={(e) => { e.preventDefault(); setIsDraggingOver(true); }}
            onDragLeave={() => setIsDraggingOver(false)}
            onDrop={handleDropZoneDrop}
            onClick={() => images.length === 0 && fileInputRef.current?.click()}
            className={`
              border-2 border-dashed rounded-none transition-colors
              ${isDraggingOver ? 'border-amber-500 bg-amber-50' : 'border-slate-200 bg-slate-50/50'}
              ${images.length === 0 ? 'cursor-pointer' : ''}
            `}
          >
            {images.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3 text-slate-400 select-none">
                <ImageIcon className="w-12 h-12 opacity-30" />
                <div className="text-center">
                  <p className="font-bold text-sm uppercase tracking-widest">Drop images here or click to upload</p>
                  <p className="text-xs mt-1">JPG, PNG, WEBP, GIF supported</p>
                </div>
              </div>
            ) : (
              <div className="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {images.map((img, index) => (
                  <div
                    key={img.localId}
                    draggable
                    onDragStart={() => handleDragStart(index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragEnd={handleDragEnd}
                    className="relative group aspect-square border border-slate-200 bg-white overflow-hidden"
                  >
                    {/* Primary badge */}
                    {index === 0 && (
                      <span className="absolute top-1 left-1 z-10 bg-amber-600 text-white text-[10px] font-bold uppercase tracking-widest px-1.5 py-0.5">
                        Primary
                      </span>
                    )}

                    {/* Image preview */}
                    <img
                      src={img.previewUrl}
                      alt={img.altText || `Product image ${index + 1}`}
                      className="w-full h-full object-cover"
                    />

                    {/* Uploading overlay */}
                    {img.uploading && (
                      <div className="absolute inset-0 bg-white/80 flex items-center justify-center">
                        <Loader2 className="w-6 h-6 animate-spin text-amber-600" />
                      </div>
                    )}

                    {/* Error overlay */}
                    {img.error && (
                      <div className="absolute inset-0 bg-red-50/90 flex items-center justify-center p-2">
                        <p className="text-xs text-red-600 text-center font-medium">Upload failed</p>
                      </div>
                    )}

                    {/* Drag handle + remove — shown on hover */}
                    {!img.uploading && (
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-start justify-between p-1.5 opacity-0 group-hover:opacity-100">
                        <GripVertical className="w-5 h-5 text-white drop-shadow cursor-grab" />
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); removeImage(img.localId); }}
                          className="bg-white/90 hover:bg-white text-slate-700 rounded-full p-0.5 shadow"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {/* "Add more" tile */}
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="aspect-square border-2 border-dashed border-slate-200 bg-slate-50 flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-amber-400 hover:bg-amber-50 transition-colors text-slate-400 hover:text-amber-600"
                >
                  <Plus className="w-6 h-6" />
                  <span className="text-[11px] font-bold uppercase tracking-widest">Add More</span>
                </div>
              </div>
            )}
          </div>

          {pendingUploads > 0 && (
            <p className="text-xs text-amber-700 font-medium flex items-center gap-2">
              <Loader2 className="w-3 h-3 animate-spin" />
              Uploading {pendingUploads} image{pendingUploads > 1 ? 's' : ''}…
            </p>
          )}
        </div>

        {/* ── Variants & Inventory ── */}
        <div className="bg-white border border-slate-200 p-8 rounded-md shadow-sm space-y-6">
          <div className="flex justify-between items-center border-b border-slate-200 pb-4">
            <h3 className="text-xl font-bold font-serif">Variants & Inventory</h3>
            <Button type="button" variant="outline" size="sm" onClick={() => append({ stock: 0 })} className="rounded-none font-bold uppercase tracking-widest text-xs">
              <Plus className="w-4 h-4 mr-2" /> Add Variant
            </Button>
          </div>

          <div className="space-y-4">
            {fields.map((field, index) => (
              <div key={field.id} className="grid grid-cols-12 gap-4 items-end p-5 border border-slate-200 bg-slate-50/50">
                <div className="col-span-3">
                  <Label className="text-xs mb-2 block font-bold uppercase tracking-wider text-slate-500">Size</Label>
                  <Input {...register(`variants.${index}.size`)} placeholder="e.g. XL" className="h-10 rounded-none border-slate-300" />
                </div>
                <div className="col-span-3">
                  <Label className="text-xs mb-2 block font-bold uppercase tracking-wider text-slate-500">Color</Label>
                  <Input {...register(`variants.${index}.color`)} placeholder="e.g. Navy" className="h-10 rounded-none border-slate-300" />
                </div>
                <div className="col-span-3">
                  <Label className="text-xs mb-2 block font-bold uppercase tracking-wider text-slate-500">Stock *</Label>
                  <Input type="number" {...register(`variants.${index}.stock`)} className="h-10 rounded-none border-slate-300" />
                </div>
                <div className="col-span-2">
                  <Label className="text-xs mb-2 block font-bold uppercase tracking-wider text-slate-500">Price Ovr.</Label>
                  <Input type="number" step="0.01" {...register(`variants.${index}.priceOverride`)} placeholder="₵" className="h-10 rounded-none border-slate-300" />
                </div>
                <div className="col-span-1 flex justify-end pb-1">
                  <Button type="button" variant="ghost" size="icon" onClick={() => remove(index)} className="text-slate-400 hover:text-destructive hover:bg-destructive/10 h-10 w-10">
                    <Trash2 className="w-5 h-5" />
                  </Button>
                </div>
              </div>
            ))}
            {fields.length === 0 && (
              <p className="text-sm text-slate-500 italic text-center py-6 border border-dashed border-slate-300 bg-slate-50">No variants defined. Product will be unavailable for purchase.</p>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-4 sticky bottom-6 bg-white p-4 border border-slate-200 rounded-md shadow-xl z-10">
          <Link href="/admin/products">
            <Button type="button" variant="outline" className="rounded-none h-12 px-8 uppercase tracking-widest font-bold border-slate-300 text-slate-600">Cancel</Button>
          </Link>
          <Button
            type="submit"
            disabled={isSubmitting || pendingUploads > 0}
            className="rounded-none h-12 px-10 uppercase tracking-widest font-bold bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-60"
          >
            {(isSubmitting || pendingUploads > 0) ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : null}
            {isEditing ? 'Update Product' : 'Create Product'}
          </Button>
        </div>
      </form>
    </div>
  );
}
