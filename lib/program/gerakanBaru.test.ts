import { test } from "node:test";
import assert from "node:assert/strict";
import { langkahBawaan, siapkanGerakan } from "./gerakanBaru.ts";

const dasar = { name: "  Dumbbell   Bench Press ", muscleGroup: "Dada", kind: "compound" as const, equipment: "Dumbbell + bench" };

test("gerakan baru: nama dirapikan, alias, region, langkah bawaan", () => {
  const r = siapkanGerakan(dasar, ["Barbell Bench Press"]);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.baris.name, "Dumbbell Bench Press");
  assert.deepEqual(r.baris.aliases, ["dumbbell bench press", "db bench press"]);
  assert.equal(r.baris.body_region, "upper");
  assert.equal(r.baris.increment_kg, 2);
  assert.equal(r.baris.is_bodyweight, false);
});

test("gerakan baru: kaki = lower, bodyweight", () => {
  const r = siapkanGerakan({ name: "Pistol Squat", muscleGroup: "Kaki", kind: "compound", equipment: "Bodyweight" }, []);
  assert.ok(r.ok && r.baris.body_region === "lower" && r.baris.is_bodyweight);
});

test("gerakan baru: tolak duplikat (beda huruf besar kecil) dan isian kosong", () => {
  const dup = siapkanGerakan(dasar, ["dumbbell bench press"]);
  assert.equal(dup.ok, false);
  assert.equal(siapkanGerakan({ ...dasar, name: "ab" }, []).ok, false);
  assert.equal(siapkanGerakan({ ...dasar, name: "123" }, []).ok, false);
  assert.equal(siapkanGerakan({ ...dasar, muscleGroup: "Leher" }, []).ok, false);
  assert.equal(siapkanGerakan({ ...dasar, equipment: "Kettlebell" }, []).ok, false);
  assert.equal(siapkanGerakan({ ...dasar, incrementKg: 0 }, []).ok, false);
});

test("gerakan baru: langkah manual dibulatkan ke 0.5", () => {
  const r = siapkanGerakan({ ...dasar, incrementKg: 2.3 }, []);
  assert.ok(r.ok && r.baris.increment_kg === 2.5);
});

test("langkah bawaan per alat", () => {
  assert.equal(langkahBawaan("Cable machine", "Bisep", "isolation"), 1);
  assert.equal(langkahBawaan("Barbell + rack", "Kaki", "compound"), 4);
  assert.equal(langkahBawaan("Machine", "Dada", "compound"), 2);
  assert.equal(langkahBawaan("Leg press", "Kaki", "compound"), 4);
});
