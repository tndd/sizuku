import test from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB } from 'fake-indexeddb';
globalThis.indexedDB=indexedDB;
import { emptyArchive,demoArchive,validateArchive,mergeArchive,catalogFor,replaceCatalog,tagValue,sortedTags } from '../lib/model.ts';
import { catalogSchema,orderedGroups,GROUP_COLORS,GROUP_ICONS,moveGroup,saveGroupAppearance,removeGroup,visibleTagQuantity,frequentTags,mergeCatalog } from '../lib/tags.ts';
import { readArchive,saveCatalog,addRecord,importArchive } from '../lib/storage.ts';
const demo=demoArchive('2026-10-18');
const legacy={format:demo.format,tags:demo.tags,records:demo.records.map(({quantities,...record})=>record)};
const baseRecord={...legacy.records[0],tags:['服薬'],quantities:{'服薬':0.5}};
test('legacy sizuku archive roundtrip preserves missing optional fields',()=>{assert.deepEqual(validateArchive(legacy),legacy);assert.equal(Object.hasOwn(validateArchive(legacy),'catalog'),false);assert.equal(Object.hasOwn(validateArchive(legacy).records[0],'quantities'),false);assert.throws(()=>validateArchive({format:'shizuku-local-v1',entries:[],catalog:{}}));});
test('quantity accepts fractional values and rejects invalid or unselected values',()=>{for(const q of [0.5,1,1000000])assert.equal(validateArchive({...legacy,records:[{...baseRecord,quantities:{服薬:q}}]}).records[0].quantities.服薬,q);for(const q of [0,-1,NaN,Infinity,1000001])assert.throws(()=>validateArchive({...legacy,records:[{...baseRecord,quantities:{服薬:q}}]}));assert.throws(()=>validateArchive({...legacy,records:[{...baseRecord,quantities:{未選択:1}}]}));});
test('counts use occurrences while quantities sum and default to one',()=>{const rows=[baseRecord,{...baseRecord,quantities:{服薬:3}},{...baseRecord,quantities:undefined,tags:['服薬','服薬']}];assert.equal(tagValue(rows,'服薬','entries'),3);assert.equal(tagValue(rows,'服薬','quantity'),4.5);assert.equal(visibleTagQuantity(1),null);assert.equal(visibleTagQuantity(.5),.5);assert.equal(sortedTags(['a','b'],[{tags:['a'],quantities:{a:100}},{tags:['b']},{tags:['b']}])[0],'b');});
test('catalog has exact source appearance enums and stable ungrouped last',()=>{assert.equal(GROUP_COLORS.length,7);assert.equal(GROUP_ICONS.length,12);assert.deepEqual(orderedGroups(['未分類','B','A']),['B','A','未分類']);const c=catalogFor(legacy);assert.equal(c.groups.at(-1),'未分類');assert.deepEqual(moveGroup(c,'未分類',-1),c);assert.equal(moveGroup(c,c.groups[1],-1).groups[0],c.groups[1]);assert.equal(catalogSchema.parse({...c,tags:Array.from({length:1000},(_,i)=>({name:`t${i}`,group:'未分類',quantified:false,unit:'',archived:false}))}).tags.length,1000);});
test('group rename and removal preserve tag observations and style',()=>{const c=catalogFor(legacy);const next=saveGroupAppearance(c,'生活','暮らし',{color:'teal',icon:'leaf'});assert.ok(next.tags.filter(t=>t.group==='暮らし').length);assert.deepEqual(next.groupStyles.暮らし,{color:'teal',icon:'leaf'});const removed=removeGroup(next,'暮らし');assert.ok(removed.tags.every(t=>t.group!=='暮らし'));assert.equal(removed.groups.at(-1),'未分類');});
test('catalog merge is idempotent, quantity preserving, and rejects definition/style/order conflicts',()=>{const c=catalogFor(legacy),a={...legacy,records:[baseRecord],catalog:c};assert.deepEqual(mergeArchive(a,a),a);const changed=structuredClone(a);changed.catalog.tags[0].unit='回';assert.throws(()=>mergeArchive(a,changed),/異なる定義/);const style=structuredClone(a);style.catalog.groupStyles={生活:{color:'teal',icon:'leaf'}};const merged=mergeArchive(a,style);assert.deepEqual(mergeArchive(merged,style),merged);assert.equal(merged.records[0].quantities.服薬,.5);const order=structuredClone(a);order.catalog.groups.reverse();assert.throws(()=>mergeArchive(a,order),/異なる定義/);});
test('CAS rejects stale edits, rename changes quantities atomically and conflicts do not mutate',()=>{const a={...legacy,records:[baseRecord],catalog:catalogFor(legacy)},before=structuredClone(a);const next=structuredClone(a.catalog);next.tags=next.tags.map(t=>t.name==='服薬'?{...t,name:'薬A',quantified:true,unit:'錠'}:t);const renamed=replaceCatalog(a,next,{from:'服薬',to:'薬A'});assert.deepEqual(renamed.records[0].tags,['薬A']);assert.deepEqual(renamed.records[0].quantities,{薬A:.5});assert.equal(renamed.catalog.revision,1);assert.throws(()=>replaceCatalog(renamed,next),/更新/);assert.deepEqual(a,before);const bad=structuredClone(a.catalog);bad.tags=bad.tags.filter(t=>t.name!=='服薬');assert.throws(()=>replaceCatalog(a,bad),/アーカイブ/);});
test('archive excludes archived tags from frequent picker without erasing past quantities',()=>{const a={...legacy,records:[baseRecord],catalog:catalogFor(legacy)},c=structuredClone(a.catalog);c.tags=c.tags.map(t=>t.name==='服薬'?{...t,archived:true,quantified:false}:t);const saved=replaceCatalog(a,c);assert.equal(saved.records[0].quantities.服薬,.5);assert.equal(frequentTags(saved.catalog,{服薬:999}).length,0);});
test('IndexedDB catalog revision CAS and failed import preserve existing records',async()=>{await addRecord(baseRecord);const initial=await readArchive(),c=catalogFor(initial);await saveCatalog(c);const saved=await readArchive();assert.throws(()=>replaceCatalog(saved,c));await assert.rejects(saveCatalog(c),/更新/);const bad=structuredClone(saved);bad.records[0].quantities.服薬=2;await assert.rejects(importArchive(bad));assert.deepEqual(await readArchive(),saved);});

test('all-tag aggregate counts posts once and sums distinct tag quantities',()=>{const rows=[{tags:['a','a','b'],quantities:{a:.5,b:2}},{tags:['a']},{tags:[]}];assert.equal(tagValue(rows,'','entries'),3);assert.equal(tagValue(rows,'','quantity'),3.5);assert.equal(tagValue([],'' ,'quantity'),0);});
test('synthetic demo shows groups and fractional and multiple quantities',()=>{assert.ok(demo.catalog);const q=demo.records.flatMap(r=>Object.values(r.quantities??{}));assert.ok(q.includes(.5));assert.ok(q.includes(2));assert.deepEqual(validateArchive(demo),demo);});

test('group editing persists color and membership without changing record content',async()=>{
 const before=await readArchive(),catalog=catalogFor(before),oldName=catalog.groups.find(g=>g!=='未分類');
 const next=saveGroupAppearance(catalog,oldName,'保存後グループ',{color:'rose',icon:'heart'});
 await saveCatalog(next);
 const reloaded=await readArchive();
 assert.deepEqual(reloaded.records,before.records);
 assert.equal(reloaded.catalog.groups.includes(oldName),false);
 assert.deepEqual(reloaded.catalog.groupStyles['保存後グループ'],{color:'rose',icon:'heart'});
 for(const tag of catalog.tags.filter(t=>t.group===oldName))assert.equal(reloaded.catalog.tags.find(t=>t.name===tag.name).group,'保存後グループ');
 const invalid={...reloaded.catalog,groups:[...reloaded.catalog.groups,'保存後グループ']};
 await assert.rejects(saveCatalog(invalid));assert.deepEqual(await readArchive(),reloaded);
});
