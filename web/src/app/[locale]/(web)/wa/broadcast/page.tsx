import { WaUnavailable } from '@/components/wa/wa-unavailable';

export default function WaBroadcastPage() {
  return <WaUnavailable title="WA 广播" note="需要接入 Meta 模板、联系人分群、发送队列、回执和费用流水后再开放。" />;
}
