import { Suspense } from 'react';
import { HomeClient } from '@/components/home/HomeClient';
import { ActiveTimers } from '@/components/session/ActiveTimer';

export default function HomePage() {
  return (
    <Suspense>
      <HomeClient top={<ActiveTimers />} />
    </Suspense>
  );
}
