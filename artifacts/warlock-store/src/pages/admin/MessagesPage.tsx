import { useAdminListMessages, getAdminListMessagesQueryKey, useAdminUpdateMessage, useAdminDeleteMessage } from '@workspace/api-client-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/lib/utils';
import { Loader2, Trash2, CheckCircle, Circle } from 'lucide-react';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

export default function MessagesPage() {
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();

  const { data, isLoading } = useAdminListMessages({
    page,
    limit: 10
  }, {
    query: { queryKey: getAdminListMessagesQueryKey({ page, limit: 10 }) }
  });

  const updateMessage = useAdminUpdateMessage();
  const deleteMessage = useAdminDeleteMessage();

  const handleToggleStatus = (id: number, currentStatus: string) => {
    updateMessage.mutate({
      id,
      data: { status: currentStatus === 'read' ? 'unread' : 'read' }
    }, {
      onSuccess: () => {
        toast.success(`Message marked as ${currentStatus === 'read' ? 'unread' : 'read'}`);
        queryClient.invalidateQueries({ queryKey: getAdminListMessagesQueryKey({ page, limit: 10 }) });
      }
    });
  };

  const handleDelete = (id: number) => {
    if (!confirm('Are you sure you want to delete this message?')) return;
    
    deleteMessage.mutate({ id }, {
      onSuccess: () => {
        toast.success(`Message deleted`);
        queryClient.invalidateQueries({ queryKey: getAdminListMessagesQueryKey({ page, limit: 10 }) });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-serif text-slate-900 mb-2">Messages</h1>
          <p className="text-slate-500">Contact form submissions from customers.</p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-md shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead className="font-bold text-xs uppercase tracking-wider w-12"></TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider w-1/4">Sender</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider">Message</TableHead>
              <TableHead className="font-bold text-xs uppercase tracking-wider text-right w-32">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={4} className="h-32 text-center">
                  <Loader2 className="w-6 h-6 animate-spin text-slate-400 mx-auto" />
                </TableCell>
              </TableRow>
            ) : !data || data.messages.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="h-32 text-center text-slate-500">
                  No messages found.
                </TableCell>
              </TableRow>
            ) : (
              data.messages.map((msg) => (
                <TableRow key={msg.id} className={msg.status === 'unread' ? 'bg-slate-50 font-medium' : ''}>
                  <TableCell>
                    <button 
                      onClick={() => handleToggleStatus(msg.id, msg.status)}
                      className={`text-slate-400 hover:text-amber-600 transition-colors`}
                    >
                      {msg.status === 'read' ? <CheckCircle className="w-5 h-5 text-emerald-500" /> : <Circle className="w-5 h-5 text-amber-500" />}
                    </button>
                  </TableCell>
                  <TableCell>
                    <div className="text-slate-900">{msg.name}</div>
                    <div className="text-xs text-slate-500">{msg.email}</div>
                    {msg.phone && <div className="text-xs text-slate-400 mt-1">{msg.phone}</div>}
                    <div className="text-xs text-slate-400 mt-2">{formatDate(msg.createdAt)}</div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm font-bold text-slate-900 mb-1">{msg.subject}</div>
                    <div className="text-sm text-slate-600 whitespace-pre-wrap">{msg.message}</div>
                  </TableCell>
                  <TableCell className="text-right align-top">
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      onClick={() => handleDelete(msg.id)}
                      className="h-8 w-8 text-slate-400 hover:text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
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
