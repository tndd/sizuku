export function sitesFixture() {
  const stamp='2026-10-01T12:00:00+09:00';
  const entry={id:'a0000000-0000-4000-8000-000000000001',date:'2026-10-01',recordedAt:stamp,updatedAt:stamp,score:null,note:'移植確認用の架空記録',tags:['散歩'],quantities:{散歩:2},pain:4};
  const summary={date:'2026-10-01',score:2,note:'架空の一日の総括',createdAt:stamp,updatedAt:stamp};
  return {format:'shizuku-local-v1',environment:'production',exportedAt:stamp,entries:[entry],summaries:[summary],catalog:{revision:7,groups:['生活','未分類'],tags:[{name:'散歩',group:'生活',quantified:true,unit:'回',archived:false}],deletedNames:['旧タグ'],groupStyles:{生活:{color:'teal',icon:'leaf'}}},trash:[{key:'entry:a0000000-0000-4000-8000-000000000002',kind:'entry',deletedAt:stamp,value:{...entry,id:'a0000000-0000-4000-8000-000000000002',note:'架空の削除済み記録'}}]};
}
