'use client';

// Form submission state: tracks pending/error, keeps API field errors for inline display and redirects to the login
// page when the organiser session has expired. Unexpected failures surface as a toast.
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { ApiError, errorMessage } from '@/lib/client/api';
import { useToast } from '@/components/ui/toast';

// Pending/error state for form submissions: keeps field errors, redirects on 401 and toasts anything unexpected.
export function useSubmit() {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const run = useCallback(
    async (task: () => Promise<void>): Promise<void> => {
      setPending(true);
      setError(null);
      try {
        await task();
      } catch (caught) {
        if (caught instanceof ApiError) {
          if (caught.status === 401) router.push('/admin/login');
          else setError(caught);
        } else {
          toast.error(errorMessage(caught));
        }
      } finally {
        setPending(false);
      }
    },
    [router, toast],
  );

  return { pending, error, run, setError };
}
