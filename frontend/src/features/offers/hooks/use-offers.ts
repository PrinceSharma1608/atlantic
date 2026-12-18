"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import { capabilities } from "@/lib/config/capabilities";
import type { OfferItem } from "@/types/domain";

export function useOffersQuery() {
  return useQuery({
    queryKey: qk.offers,
    queryFn: () => apiFetch<OfferItem[]>("/offers/"),
    staleTime: 60_000,
    enabled: capabilities.mockModules,
  });
}

export function useAcceptOfferMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (offerId: number) =>
      apiFetch<OfferItem>(`/offers/${offerId}/accept/`, {
        method: "POST",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.offers });
      void queryClient.invalidateQueries({ queryKey: qk.applications.all });
      void queryClient.invalidateQueries({ queryKey: qk.dashboard });
    },
  });
}

export function useDeclineOfferMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (offerId: number) =>
      apiFetch<OfferItem>(`/offers/${offerId}/decline/`, {
        method: "POST",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.offers });
      void queryClient.invalidateQueries({ queryKey: qk.applications.all });
      void queryClient.invalidateQueries({ queryKey: qk.dashboard });
    },
  });
}
