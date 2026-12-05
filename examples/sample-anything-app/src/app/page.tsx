'use client';

import React from 'react';
import { useUser } from '@/utilities/runtime-helpers';

export default function HomePage() {
  const { data: user, loading } = useUser();

  return (
    <main>
      <h1>ClientPulse AI</h1>
      <p>{loading ? 'Loading session...' : user ? `Signed in as ${user.email}` : 'Please sign in'}</p>
    </main>
  );
}
