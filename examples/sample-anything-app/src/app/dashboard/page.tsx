'use client';

import React, { useState } from 'react';
import { useUser, useUpload } from '@/utilities/runtime-helpers';

export default function DashboardPage() {
  const { data: user } = useUser();
  const [upload, { loading: uploading }] = useUpload();
  const [assetUrl, setAssetUrl] = useState<string | null>(null);

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const result = await upload({ file });
    if (result?.url) {
      setAssetUrl(result.url);
    }
  }

  return (
    <section>
      <h2>Dashboard — {user?.email ?? 'Guest'}</h2>
      <input type="file" onChange={handleFileChange} disabled={uploading} />
      {assetUrl ? <p>Uploaded to {assetUrl}</p> : null}
    </section>
  );
}
