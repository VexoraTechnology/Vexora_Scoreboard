// Admin API: remove one newsletter subscriber.
import { adminRoute } from '@/lib/http/handler';
import { deleteSubscriber } from '@/lib/services/content';

export const dynamic = 'force-dynamic';

export const DELETE = adminRoute<{ id: string }>(async ({ params }) => {
  await deleteSubscriber(params.id);
});
