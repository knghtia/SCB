"use client";
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export function useProtectedRoute() {
  const router = useRouter();
  useEffect(() => {
    const token = localStorage.getItem('idToken');
    if (!token) router.replace('/auth');
  }, [router]);
}
