import { WaUnavailable } from '@/components/wa/wa-unavailable';

export default function WaHistoryPage() {
  return <WaUnavailable title="WA 会话" note="需要接入真实 WhatsApp webhook、会话、消息和发送权限后再开放。" />;
}
