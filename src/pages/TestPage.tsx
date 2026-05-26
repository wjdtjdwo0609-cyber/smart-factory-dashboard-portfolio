import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { FlaskConical, RotateCcw, Send, Zap } from 'lucide-react';
import {
  PROCESS_STEPS,
  X_BITS,
  Y_BITS,
  fetchTestLabSnapshot,
  pulseDefectForTest,
  pulseGoodForTest,
  resetTestLabData,
  toggleTestIoBit,
  updateFactoryStatusForTest,
} from '@/contexts/factory-test-lab';

const TestPage = () => {
  const [blueQty, setBlueQty] = useState(0);
  const [greenQty, setGreenQty] = useState(0);
  const [defectQty, setDefectQty] = useState(0);
  const [weight, setWeight] = useState(0);
  const [process, setProcess] = useState('대기');
  const [io, setIo] = useState<Record<string, boolean>>({});
  const [logWeight, setLogWeight] = useState(98);
  const [defectType, setDefectType] = useState('나사풀림');
  const [labels, setLabels] = useState({ blue: 'Blue', green: 'Green' });

  // 초기 로드
  useEffect(() => {
    (async () => {
      const snapshot = await fetchTestLabSnapshot();
      setBlueQty(snapshot.factory.blueQty);
      setGreenQty(snapshot.factory.greenQty);
      setDefectQty(snapshot.factory.defectQty);
      setWeight(snapshot.factory.weight);
      setProcess(snapshot.factory.process);
      setIo(snapshot.io);
      setLabels(snapshot.labels);
    })();
  }, []);

  const updateFactory = async () => {
    try {
      await updateFactoryStatusForTest({ blueQty, greenQty, defectQty, weight, process });
      toast.success('factory_status 업데이트');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'factory_status 업데이트 실패');
    }
  };

  const toggleBit = async (key: string, val: boolean) => {
    setIo(prev => ({ ...prev, [key]: val }));
    try {
      await toggleTestIoBit(key, val);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'I/O 업데이트 실패');
    }
  };

  const pulseGood = async () => {
    // 색상 선택 (라벨 기준)
    const useBlue = window.confirm(`양품 +1 — 어느 색?\n확인=${labels.blue}(D20), 취소=${labels.green}(D21)`);
    try {
      await pulseGoodForTest(useBlue, logWeight);
      toast.success(`${useBlue ? labels.blue : labels.green} +1`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '양품 펄스 실패');
    }
  };

  const pulseDefect = async () => {
    try {
      await pulseDefectForTest(defectType);
      toast.success(`불량 +1 (${defectType})`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '불량 펄스 실패');
    }
  };

  const resetAll = async () => {
    if (!confirm('모든 테스트 데이터를 초기화할까요? (생산이력 포함)')) return;
    await resetTestLabData();
    setBlueQty(0); setGreenQty(0); setDefectQty(0); setWeight(0); setProcess('대기');
    const cleared: Record<string, boolean> = {};
    [...X_BITS, ...Y_BITS].forEach(b => cleared[b.key] = false);
    setIo(cleared);
    toast.success('전체 초기화 완료');
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FlaskConical className="w-5 h-5 text-primary" />
          <h2 className="text-xl font-bold">테스트 코너</h2>
          <span className="text-xs text-muted-foreground">PLC 시뮬레이터 없이 DB 값을 직접 조작합니다</span>
        </div>
      </div>

      <div className="space-y-4 mt-4">
        <div className="flex justify-end">
          <Button variant="destructive" size="sm" onClick={resetAll}>
            <RotateCcw className="w-4 h-4 mr-1" /> 전체 초기화
          </Button>
        </div>
          <Card className="p-4 space-y-3">
        <h3 className="font-semibold">factory_status (대시보드 카운트)</h3>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div>
            <Label className="flex items-center gap-1">
              <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: 'hsl(217 91% 60%)' }} />
              {labels.blue} <span className="text-[10px] text-muted-foreground">D20</span>
            </Label>
            <Input type="number" value={blueQty} onChange={e => setBlueQty(+e.target.value)} />
          </div>
          <div>
            <Label className="flex items-center gap-1">
              <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: 'hsl(142 71% 45%)' }} />
              {labels.green} <span className="text-[10px] text-muted-foreground">D21</span>
            </Label>
            <Input type="number" value={greenQty} onChange={e => setGreenQty(+e.target.value)} />
          </div>
          <div><Label>불량 <span className="text-[10px] text-muted-foreground">D22</span></Label><Input type="number" value={defectQty} onChange={e => setDefectQty(+e.target.value)} /></div>
          <div><Label>무게(g)</Label><Input type="number" value={weight} onChange={e => setWeight(+e.target.value)} /></div>
          <div>
            <Label>현재 공정</Label>
            <Select value={process} onValueChange={setProcess}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{PROCESS_STEPS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">양품 합계 = {blueQty + greenQty} (D20 + D21 자동 계산)</p>
        <Button onClick={updateFactory}><Send className="w-4 h-4 mr-1" /> 적용</Button>
      </Card>

      <Card className="p-4 space-y-3">
        <h3 className="font-semibold">생산 이벤트 펄스</h3>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-32"><Label>무게(g)</Label><Input type="number" value={logWeight} onChange={e => setLogWeight(+e.target.value)} /></div>
          <Button onClick={pulseGood} className="bg-green-600 hover:bg-green-700"><Zap className="w-4 h-4 mr-1" /> 양품 +1</Button>
          <div className="w-40">
            <Label>불량 종류</Label>
            <Select value={defectType} onValueChange={setDefectType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="나사풀림">나사풀림</SelectItem>
                <SelectItem value="스크래치">스크래치</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button onClick={pulseDefect} variant="destructive"><Zap className="w-4 h-4 mr-1" /> 불량 +1</Button>
        </div>
        <p className="text-xs text-muted-foreground">production_logs에 이벤트가 추가되고 io_status 카운트가 올라갑니다.</p>
      </Card>

      <Card className="p-4 space-y-3">
        <h3 className="font-semibold">X 입력 (센서)</h3>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {X_BITS.map(b => (
            <div key={b.key} className="flex items-center justify-between p-2 rounded border border-border">
              <span className="text-sm">{b.label}</span>
              <Switch checked={!!io[b.key]} onCheckedChange={v => toggleBit(b.key, v)} />
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-4 space-y-3">
        <h3 className="font-semibold">Y 출력 (액추에이터)</h3>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {Y_BITS.map(b => (
            <div key={b.key} className="flex items-center justify-between p-2 rounded border border-border">
              <span className="text-sm">{b.label}</span>
              <Switch checked={!!io[b.key]} onCheckedChange={v => toggleBit(b.key, v)} />
            </div>
          ))}
        </div>
      </Card>
      </div>
    </div>
  );
};

export default TestPage;
