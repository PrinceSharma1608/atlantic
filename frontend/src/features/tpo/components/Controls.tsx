"use client";
import { Flyer } from "@/components/feedback/Flyer";
import { useState } from "react";
import Link from "next/link";
import { useTpoStudentOptionsQuery } from "../hooks/use-tpo-admin";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
export const selectStyle =
  "block mt-1 min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm";
export type Choice = readonly [string | number, string];
export function Pick({
  label,
  items,
  value,
  onChange,
  empty = "Choose…",
  required = false,
}: {
  label: string;
  items: Choice[];
  value: string;
  onChange: (v: string) => void;
  empty?: string;
  required?: boolean;
}) {
  return (
    <label className="block min-w-0 text-sm font-medium">
      {label}
      <select
        aria-label={label}
        required={required}
        className={selectStyle}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{empty}</option>
        {items.map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Choices({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: Choice[];
  value: (string | number)[];
  onChange: (v: (string | number)[]) => void;
}) {
  const [q, search] = useState("");
  return (
    <details className="border-border bg-surface rounded-lg border p-3 text-sm">
      <summary className="cursor-pointer font-medium">
        {label} · {value.length || "All"}
      </summary>
      {items.length > 8 && (
        <Input
          className="mt-2"
          aria-label={"Search " + label}
          placeholder="Search…"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      )}
      <div className="max-h-52 overflow-y-auto">
        {items
          .filter(([, v]) => v.toLowerCase().includes(q.toLowerCase()))
          .map(([k, v]) => (
            <label key={k} className="flex items-center gap-2 py-2">
              <input
                type="checkbox"
                checked={value.includes(k)}
                onChange={(e) =>
                  onChange(e.target.checked ? [...value, k] : value.filter((x) => x !== k))
                }
              />
              {v}
            </label>
          ))}
      </div>
      {!items.length && <p> No options available </p>}
      {!!value.length && (
        <button type="button" className="text-primary" onClick={() => onChange([])}>
          Clear selection
        </button>
      )}
    </details>
  );
}
export function Directory({
  selected,
  toggle,
}: {
  selected?: string[];
  toggle?: (id: string) => void;
}) {
  const [q, set] = useState(""),
    [offset, page] = useState(0);
  const result = useTpoStudentOptionsQuery(q, offset);
  return (
    <section className="border-border bg-surface space-y-3 rounded-xl border p-5">
      <Input
        aria-label="Find student"
        placeholder="Search by name or registration number"
        value={q}
        onChange={(e) => {
          set(e.target.value);
          page(0);
        }}
      />
      {selected?.map((id) => (
        <button
          type="button"
          className="bg-primary/10 mr-2 rounded-lg p-2 text-sm"
          key={id}
          onClick={() => toggle?.(id)}
        >
          {id} ×
        </button>
      ))}
      <p role="status" className="text-muted-foreground text-sm">
        {q.trim().length < 2 ? (
          "Enter at least two characters"
        ) : result.isError ? (
          "Search failed. Try again."
        ) : result.isPending ? (
          <Flyer compact />
        ) : !result.data.results.length ? (
          "No matching students"
        ) : (
          "Active students"
        )}
      </p>
      {result.data?.results.map((s) => {
        const content = (
          <>
            <strong>{s.name}</strong> · {s.regNo}
          </>
        );
        return toggle ? (
          <label key={s.regNo} className="block py-2">
            <input
              type="checkbox"
              checked={selected?.includes(s.regNo)}
              onChange={() => toggle(s.regNo)}
            />{" "}
            {content}
          </label>
        ) : (
          <Link
            key={s.regNo}
            className="border-border hover:text-primary block border-t py-3"
            href={"/admin/students/" + s.regNo}
          >
            {content} →
          </Link>
        );
      })}
      {(offset > 0 || result.data?.hasMore) && (
        <div className="flex justify-between">
          <Button type="button" disabled={!offset} onClick={() => page(offset - 25)}>
            Previous
          </Button>
          <Button type="button" disabled={!result.data?.hasMore} onClick={() => page(offset + 25)}>
            Next
          </Button>
        </div>
      )}
    </section>
  );
}
export function localDate(value?: string | null) {
  if (!value) return "";
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
