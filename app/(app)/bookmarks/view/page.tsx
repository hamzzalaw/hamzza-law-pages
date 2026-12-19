import { Suspense } from 'react';
import { BookmarksViewScreen } from '@/features/legal/BookmarksViewScreen';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <BookmarksViewScreen />
    </Suspense>
  );
}
