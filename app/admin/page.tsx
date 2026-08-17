"use client";

import Link from "next/link";

const sezioni = [
  {
    href: "/admin/scuole",
    titolo: "Scuole",
    testo: "Crea e consulta le scuole",
  },
  {
    href: "/admin/classi",
    titolo: "Classi",
    testo: "Crea le classi e assegna gli operatori",
  },
  {
    href: "/admin/bambini",
    titolo: "Bambini",
    testo: "Anagrafica e genitori di riferimento",
  },
  {
    href: "/admin/utenti",
    titolo: "Utenti",
    testo: "Crea operatori e genitori",
  },
  {
    href: "/admin/presenze",
    titolo: "Presenze",
    testo: "Riapri una giornata chiusa o correggi una registrazione",
  },
];

export default function AdminPage() {
  return (
    <div className="max-w-2xl">
      <h1 className="mb-6 text-xl font-semibold">Amministrazione</h1>
      <ul className="grid gap-3 sm:grid-cols-2">
        {sezioni.map((s) => (
          <li key={s.href}>
            <Link
              href={s.href}
              className="block rounded border p-4 hover:bg-gray-50"
            >
              <span className="block font-medium">{s.titolo}</span>
              <span className="block text-sm text-gray-600">{s.testo}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}