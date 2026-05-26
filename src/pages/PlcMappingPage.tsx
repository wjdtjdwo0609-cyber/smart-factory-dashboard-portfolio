import { useState } from 'react';
import { toast } from 'sonner';
import { Cpu, Plus, Pencil, Trash2, Save, X, Loader2 } from 'lucide-react';
import { usePlcMappings } from '@/contexts/plc-control/presentation/usePlcMappings';
import type { PlcMapping } from '@/contexts/plc-control/domain/plcMapping';

const PlcMappingPage = () => {
  const { mappings, loading, saving, addMapping, updateMapping, deleteMapping } = usePlcMappings('A');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ tag_name: '', address: '', description: '' });
  const [isAdding, setIsAdding] = useState(false);
  const [newForm, setNewForm] = useState({ tag_name: '', address: '', description: '' });

  const handleAdd = async () => {
    try {
      await addMapping(newForm);
      toast.success('PLC 주소가 추가되었습니다.');
      setNewForm({ tag_name: '', address: '', description: '' });
      setIsAdding(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : '알 수 없는 오류';
      toast.error('추가 실패: ' + (message.includes('duplicate') ? '이미 존재하는 태그명입니다.' : message));
      return;
    }
  };

  const startEdit = (m: PlcMapping) => {
    setEditingId(m.id);
    setEditForm({ tag_name: m.tag_name, address: m.address, description: m.description });
  };

  const handleUpdate = async () => {
    if (!editingId) return;

    try {
      await updateMapping(editingId, editForm);
      toast.success('PLC 주소가 수정되었습니다.');
      setEditingId(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : '알 수 없는 오류';
      toast.error('수정 실패: ' + message);
      return;
    }
  };

  const handleDelete = async (id: string, tagName: string) => {
    if (!confirm(`'${tagName}' 주소를 삭제하시겠습니까?`)) return;
    try {
      await deleteMapping(id);
      toast.success('삭제되었습니다.');
    } catch (error) {
      const message = error instanceof Error ? error.message : '알 수 없는 오류';
      toast.error('삭제 실패: ' + message);
      return;
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="card-industrial">
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-accent/10 border border-accent/20">
              <Cpu className="w-5 h-5 text-accent" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-foreground">PLC 주소록 (v2.0 라인)</h2>
              <p className="text-xs text-muted-foreground">PLC1~6 분산 라인의 태그명 ↔ 메모리 주소 매핑</p>
            </div>
          </div>
          {!isAdding && (
            <button
              onClick={() => setIsAdding(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:brightness-110 transition-all"
            >
              <Plus className="w-4 h-4" />
              추가
            </button>
          )}
        </div>

        {/* Add Form */}
        {isAdding && (
          <div className="mb-6 p-4 rounded-lg border border-primary/30 bg-primary/5 space-y-3">
            <p className="text-xs text-muted-foreground">새 PLC 주소 추가</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                value={newForm.tag_name}
                onChange={(e) => setNewForm({ ...newForm, tag_name: e.target.value })}
                placeholder="태그명 (예: V1_OK)"
                className="rounded-lg border border-border bg-secondary px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/50 outline-none"
              />
              <input
                value={newForm.address}
                onChange={(e) => setNewForm({ ...newForm, address: e.target.value })}
                placeholder="주소 (예: M20 또는 X213)"
                className="rounded-lg border border-border bg-secondary px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/50 outline-none"
              />
              <input
                value={newForm.description}
                onChange={(e) => setNewForm({ ...newForm, description: e.target.value })}
                placeholder="설명 (선택)"
                className="rounded-lg border border-border bg-secondary px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/50 outline-none"
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleAdd}
                disabled={saving}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:brightness-110 transition-all disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                저장
              </button>
              <button
                onClick={() => { setIsAdding(false); setNewForm({ tag_name: '', address: '', description: '' }); }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-border text-muted-foreground text-sm hover:text-foreground transition-all"
              >
                <X className="w-3.5 h-3.5" />
                취소
              </button>
            </div>
          </div>
        )}

        {/* Table */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 text-muted-foreground animate-spin" />
          </div>
        ) : mappings.length === 0 ? (
          <p className="text-muted-foreground text-center py-8">
            등록된 PLC 주소가 없습니다. "추가" 버튼으로 시작할 수 있습니다.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="text-left py-3 px-4">태그명</th>
                  <th className="text-left py-3 px-4">주소</th>
                  <th className="text-left py-3 px-4">설명</th>
                  <th className="text-left py-3 px-4">수정일</th>
                  <th className="text-right py-3 px-4">작업</th>
                </tr>
              </thead>
              <tbody>
                {mappings.map((m) => (
                  <tr key={m.id} className="border-b border-border/50 hover:bg-secondary/50 transition-colors">
                    {editingId === m.id ? (
                      <>
                        <td className="py-2 px-4">
                          <input
                            value={editForm.tag_name}
                            onChange={(e) => setEditForm({ ...editForm, tag_name: e.target.value })}
                            className="w-full rounded border border-border bg-secondary px-2 py-1.5 text-sm font-mono text-foreground outline-none focus:ring-1 focus:ring-primary/50"
                          />
                        </td>
                        <td className="py-2 px-4">
                          <input
                            value={editForm.address}
                            onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                            className="w-full rounded border border-border bg-secondary px-2 py-1.5 text-sm font-mono text-foreground outline-none focus:ring-1 focus:ring-primary/50"
                          />
                        </td>
                        <td className="py-2 px-4">
                          <input
                            value={editForm.description}
                            onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                            className="w-full rounded border border-border bg-secondary px-2 py-1.5 text-sm text-foreground outline-none focus:ring-1 focus:ring-primary/50"
                          />
                        </td>
                        <td className="py-2 px-4" />
                        <td className="py-2 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={handleUpdate}
                              disabled={saving}
                              className="p-1.5 rounded text-primary hover:bg-primary/10 transition-colors disabled:opacity-50"
                            >
                              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              className="p-1.5 rounded text-muted-foreground hover:bg-secondary transition-colors"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-3 px-4 font-mono font-medium text-accent">{m.tag_name}</td>
                        <td className="py-3 px-4 font-mono">{m.address}</td>
                        <td className="py-3 px-4 text-muted-foreground">{m.description}</td>
                        <td className="py-3 px-4 text-muted-foreground text-xs">
                          {new Date(m.updated_at).toLocaleString('ko-KR')}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => startEdit(m)}
                              className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(m.id, m.tag_name)}
                              className="p-1.5 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default PlcMappingPage;
