// Bilan d'un stage : ce que voit la famille (functions/bilan-stage.js) et le classement du club (js/14na-bilan-stage.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
const serveur = createRequire(import.meta.url)("../../functions/bilan-stage.js");
const ctx={ evalJoursStage:ev=>{const j=serveur.joursDuStage(ev.date,ev.dateFin);return j.length>1?j:[];}, evalCle:(id,j)=>j?id+"__"+j:id,
  evalNorm:s=>String(s||"").toLowerCase() };
vm.createContext(ctx); vm.runInContext(readFileSync(new URL("../../js/14na-bilan-stage.js",import.meta.url),"utf8"),ctx);
const ev={id:"e1",date:"2027-02-15",dateFin:"2027-02-17"}, C=["Tir","Dribble"];
const evals={ "e1__2027-02-15":{a:{Tir:4,Dribble:4},b:{Tir:3,Dribble:3}}, "e1__2027-02-16":{a:{Tir:4,Dribble:5},b:{Tir:3,Dribble:3}},
  "e1__2027-02-17":{b:{Tir:3,Dribble:3}}, "e1__publie":{jours:["2027-02-15","2027-02-16"],criteres:C}, "e1__mots":{a:{fort:"Tir",travail:""},b:{fort:"Secret de B"}} };
const gens=[{key:"a",prenom:"Ana",nom:"A"},{key:"b",prenom:"Bo",nom:"B"}];

test("classement : un jour d'absence compte 0, l'absent ne reste pas en tête",()=>{
  const l=ctx.bilanClassement(ev,gens,evals,C,"score");
  assert.equal(JSON.stringify(l.map(x=>[x.p.key,x.score,x.presents])),JSON.stringify([["b",6,3],["a",5.7,2]]));
  assert.strictEqual(l[1].moyenne,8.5);
});
test("fiche : seuls les jours publiés et l'enfant demandé sortent",()=>{
  const f=serveur.ficheDe({eventId:"e1",date:ev.date,dateFin:ev.dateFin,evals,cles:["a"],aujourdhui:"2027-02-16"});
  assert.strictEqual(f.jours.length,2); assert.strictEqual(f.moyenne,null);
  assert.deepStrictEqual(f.jours.map(j=>j.total),[8,9]);
  assert.ok(!JSON.stringify(f).includes("Secret de B"));
});
test("fiche : la moyenne arrive à la fin du stage, sur les jours présents",()=>{
  const e=Object.assign({},evals,{"e1__publie":{jours:serveur.joursDuStage(ev.date,ev.dateFin),criteres:C}});
  const f=serveur.ficheDe({eventId:"e1",date:ev.date,dateFin:ev.dateFin,evals:e,cles:["a"],aujourdhui:"2027-02-17"});
  assert.strictEqual(f.moyenne,8.5); assert.strictEqual(f.presents,2); assert.strictEqual(f.nbJours,3);
  assert.strictEqual(f.jours[2].total,null);
});
test("rien sans journée publiée ; saison au 1er juillet",()=>{
  const f=serveur.ficheDe({eventId:"e1",date:ev.date,dateFin:ev.dateFin,evals:{},cles:["a"],aujourdhui:"2027-03-01"});
  assert.strictEqual(f.jours.length,0); assert.strictEqual(f.mot,null);
  assert.strictEqual(serveur.saisonDe("2027-02-15"),"2026-2027"); assert.strictEqual(serveur.saisonDe("2027-07-02"),"2027-2028");
});

test("fiche club : les notes d'un seul enfant, moyenne sur ses jours présents",()=>{
  const d=ctx.bilanFicheDonnees(ev,gens[0],evals,C);
  assert.equal(JSON.stringify(d.jours.map(j=>j.total)),"[8,9,null]");
  assert.strictEqual(d.moyenne,8.5);
  assert.ok(!JSON.stringify(d).includes("Secret de B"));
});

test("fiche famille : les étoiles suivent le choix du club",()=>{
  const d=(st)=>serveur.ficheDe({eventId:"e1",date:ev.date,dateFin:ev.dateFin,evals:Object.assign({},evals,st),cles:["a"],aujourdhui:"2027-02-16"});
  assert.strictEqual(d({}).etoiles,false);
  assert.strictEqual(d({"e1__style":{etoiles:true}}).etoiles,true);
});
