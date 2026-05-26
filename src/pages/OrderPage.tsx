import { useState } from 'react';
import { toast } from 'sonner';
import { Package, Send, Clock, Loader2, CheckCircle2, Trash2 } from 'lucide-react';
import {
  PRODUCT_TYPES,
  calculateOrderProgress,
  canDeleteOrder,
  getOrderDeleteBlockReason,
  type ProductionOrder,
} from '@/contexts/production-order/domain/order';
import { useOrders } from '@/contexts/production-order/presentation/useOrders';

const statusConfig: Record<string, { icon: React.ReactNode; className: string }> = {
  '대기': { icon: <Clock className="w-4 h-4" />, className: 'text-warning border-warning/30 bg-warning/10' },
  '생산중': { icon: <Loader2 className="w-4 h-4 animate-spin" />, className: 'text-info border-info/30 bg-info/10' },
  '완료': { icon: <CheckCircle2 className="w-4 h-4" />, className: 'text-success border-success/30 bg-success/10' },
};

const OrderPage = () => {
  const [productType, setProductType] = useState(PRODUCT_TYPES[0]);
  const [quantity, setQuantity] = useState('');
  const { orders, loading, saving, stats, createOrder, deleteOrder } = useOrders();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createOrder(productType, quantity);
      toast.success('주문이 등록되었습니다.');
      setQuantity('');
    } catch (error) {
      const message = error instanceof Error ? error.message : '주문 등록에 실패했습니다.';
      toast.error(message);
      if (message !== '수량을 올바르게 입력해주세요.') console.error(error);
    }
  };

  const handleDelete = async (order: ProductionOrder) => {
    const blockReason = getOrderDeleteBlockReason(order);
    if (blockReason) {
      toast.error(blockReason);
      return;
    }
    if (!window.confirm('이 주문을 삭제하시겠습니까?')) return;

    try {
      await deleteOrder(order);
      toast.success('주문이 삭제되었습니다.');
    } catch (error) {
      toast.error('주문 삭제에 실패했습니다.');
      console.error(error);
    }
  };

  return (
    <div className="animate-fade-in space-y-6">
      {/* Order Form */}
      <div className="card-industrial">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 rounded-lg bg-primary/10 border border-primary/20">
            <Package className="w-5 h-5 text-primary" />
          </div>
          <h2 className="text-xl font-semibold text-foreground">새 주문 등록</h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">제품 타입</label>
              <select
                value={productType}
                onChange={(e) => setProductType(e.target.value)}
                className="w-full rounded-lg border border-border bg-secondary px-4 py-3 text-foreground focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all outline-none"
              >
                {PRODUCT_TYPES.map(type => (
                  <option key={type} value={type}>{type} {type === '8핀 소켓' ? '(49 g)' : '(83 g)'}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">수량</label>
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="수량을 입력하세요"
                className="w-full rounded-lg border border-border bg-secondary px-4 py-3 text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all outline-none"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-6 py-3 rounded-lg bg-primary text-primary-foreground font-semibold hover:brightness-110 transition-all disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            주문하기
          </button>
        </form>
      </div>

      {/* 집계 */}
      <div className="card-industrial">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-center">
          <div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">총 주문</p>
            <p className="text-2xl font-bold font-mono">{stats.total}</p>
          </div>
          <div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">대기</p>
            <p className="text-2xl font-bold font-mono text-warning">{stats.wait}</p>
          </div>
          <div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">생산중</p>
            <p className="text-2xl font-bold font-mono text-info">{stats.running}</p>
          </div>
          <div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">완료</p>
            <p className="text-2xl font-bold font-mono text-success">{stats.done}</p>
          </div>
        </div>
      </div>

      {/* Order List */}
      <div className="card-industrial">
        <h2 className="text-xl font-semibold text-foreground mb-6">주문 내역</h2>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 text-muted-foreground animate-spin" />
          </div>
        ) : orders.length === 0 ? (
          <p className="text-muted-foreground text-center py-8">등록된 주문이 없습니다.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="text-left py-3 px-4">제품</th>
                  <th className="text-left py-3 px-4">진행률</th>
                  <th className="text-left py-3 px-4">상태</th>
                  <th className="text-left py-3 px-4">등록일</th>
                  <th className="text-left py-3 px-4">관리</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => {
                  const status = statusConfig[order.status] || statusConfig['대기'];
                  const canDelete = canDeleteOrder(order);
                  const produced = order.produced_qty ?? 0;
                  const target = order.target_qty ?? 0;
                  const pct = calculateOrderProgress(order);
                  const barColor = order.status === '완료'
                    ? 'bg-success'
                    : order.status === '생산중'
                      ? 'bg-info'
                      : 'bg-muted-foreground/30';
                  return (
                    <tr key={order.id} className="border-b border-border/50 hover:bg-secondary/50 transition-colors">
                      <td className="py-3 px-4 font-mono font-medium">{order.product_type}</td>
                      <td className="py-3 px-4 min-w-[180px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-secondary overflow-hidden">
                            <div className={`h-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-xs font-mono text-muted-foreground whitespace-nowrap">
                            {produced.toLocaleString()} / {target.toLocaleString()}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${status.className}`}>
                          {status.icon}
                          {order.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-muted-foreground">
                        {new Date(order.created_at).toLocaleString('ko-KR')}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          onClick={() => handleDelete(order)}
                          disabled={!canDelete}
                          className={`p-2 rounded-md transition-colors ${
                            canDelete
                              ? 'text-muted-foreground hover:text-destructive hover:bg-destructive/10'
                              : 'text-muted-foreground/30 cursor-not-allowed'
                          }`}
                          title={canDelete ? '주문 삭제' : `${order.status} 상태에서는 삭제할 수 없습니다`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default OrderPage;
