import { redirect } from "next/navigation";

/** Membuka Money langsung ke Daily (tempat mencatat). Ringkasan ada di /uang/overview. */
export default function MoneyPage() {
  redirect("/uang/harian");
}
