import { notFound } from 'next/navigation';
import { getLocale } from 'next-intl/server';
import { getComplaint } from '@/lib/fixtures/complaints';
import { ComplaintDetailClient } from './complaint-detail-client';

interface Props {
  params: Promise<{ id: string; locale: string }>;
}

export default async function ComplaintDetailPage({ params }: Props) {
  const { id } = await params;
  const locale = await getLocale();
  const complaint = getComplaint(id);
  if (!complaint) notFound();
  return <ComplaintDetailClient complaint={complaint} locale={locale} />;
}
