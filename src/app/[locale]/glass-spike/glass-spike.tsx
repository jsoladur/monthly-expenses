"use client";

import { useState } from "react";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Trash2 } from "lucide-react";
import { GlassButton } from "@/components/liquid-glass";
import { GlassSelect } from "@/components/liquid-glass/glass-select";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
  GlassDialogTrigger,
} from "@/components/liquid-glass/glass-dialog";

// UC-36a spike only: copy is inline on purpose (the page is deleted in UC-36b).
const COPY = {
  en: {
    title: "Liquid Glass spike",
    newTicket: "New expense ticket",
    save: "Save",
    category: "Category",
    pick: "Choose a category",
    name: "Name",
    clear: "Clear",
    del: "Delete month",
    q: "Delete December 2026?",
    d: "Its incomes, fixed lines and tickets are deleted too. This can't be undone.",
    cancel: "Cancel",
    confirm: "Delete",
    deleted: "Deleted (spike: nothing was changed)",
  },
  es: {
    title: "Prueba de Liquid Glass",
    newTicket: "Nuevo ticket de gasto",
    save: "Guardar",
    category: "Categoría",
    pick: "Elige una categoría",
    name: "Nombre",
    clear: "Borrar",
    del: "Eliminar mes",
    q: "¿Eliminar diciembre de 2026?",
    d: "También se eliminan sus ingresos, líneas fijas y tickets. No se puede deshacer.",
    cancel: "Cancelar",
    confirm: "Eliminar",
    deleted: "Eliminado (prueba: no se ha cambiado nada)",
  },
} as const;

export function GlassSpike({ locale }: { locale: "en" | "es" }) {
  const c = COPY[locale];
  const [category, setCategory] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [result, setResult] = useState("");

  return (
    <main
      data-testid="glass-spike"
      className="relative isolate min-h-dvh bg-[radial-gradient(ellipse_at_20%_10%,#2f5fa8_0%,transparent_55%),radial-gradient(ellipse_at_80%_90%,#2e8b57_0%,transparent_50%)] bg-[#1B3A6B] p-6 text-white"
    >
      <h1 className="mb-6 text-xl font-semibold">{c.title}</h1>
      <div className="flex max-w-md flex-col gap-6">
        <div className="flex flex-wrap gap-2">
          <GlassButton data-testid="spike-clear-button">{c.newTicket}</GlassButton>
          <GlassButton material="tinted" className="bg-[#1B3A6B] text-white">
            {c.save}
          </GlassButton>
        </div>

        <GlassSelect
          label={c.category}
          placeholder={c.pick}
          value={category}
          onValueChange={setCategory}
          options={[
            { value: "food", label: locale === "es" ? "Alimentación" : "Groceries" },
            { value: "leisure", label: locale === "es" ? "Ocio" : "Leisure" },
            { value: "other", label: locale === "es" ? "Otros" : "Other" },
          ]}
        />
        <p data-testid="spike-category">{category ?? "-"}</p>

        <Field>
          <FieldLabel>{c.name}</FieldLabel>
          <GlassInput
            data-testid="spike-input"
            value={name}
            onValueChange={setName}
            clearLabel={c.clear}
          />
        </Field>
        <p data-testid="spike-name">{name || "-"}</p>

        <GlassDialog alert>
          <GlassDialogTrigger icon={<Trash2 className="size-4" />} iconPosition="start">
            {c.del}
          </GlassDialogTrigger>
          <GlassDialogContent>
            <GlassDialogTitle>{c.q}</GlassDialogTitle>
            <GlassDialogDescription>{c.d}</GlassDialogDescription>
            <GlassDialogFooter>
              <GlassDialogClose>{c.cancel}</GlassDialogClose>
              <GlassDialogClose variant="solid" onClick={() => setResult(c.deleted)}>
                {c.confirm}
              </GlassDialogClose>
            </GlassDialogFooter>
          </GlassDialogContent>
        </GlassDialog>
        <p data-testid="spike-result">{result || "-"}</p>
      </div>
    </main>
  );
}
