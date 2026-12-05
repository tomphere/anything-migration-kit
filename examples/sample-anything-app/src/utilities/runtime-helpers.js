'use client';

import { useEffect, useState } from 'react';

// Simulated Create.xyz / Anything proprietary client runtime hooks
export function useUser() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/_create/api/auth/session')
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (active) {
          setData(payload?.user ?? null);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { data, loading };
}

export function useUpload() {
  const [uploading, setUploading] = useState(false);

  async function upload({ file, url }) {
    setUploading(true);
    try {
      const formData = new FormData();
      if (file) formData.append('file', file);
      if (url) formData.append('url', url);

      const response = await fetch('/_create/api/upload/', {
        method: 'POST',
        body: formData,
      });
      if (!response.ok) {
        return { error: `Upload failed with status ${response.status}` };
      }
      const data = await response.json();
      return { url: data.url, mimeType: data.mimeType || 'application/octet-stream' };
    } finally {
      setUploading(false);
    }
  }

  return [upload, { loading: uploading }];
}
