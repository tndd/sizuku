// Fail closed until owner authentication and a separately authorized data repository are configured.
// Never trust a client-supplied owner, repository, path, or authorization header.
export async function GET(){return Response.json({status:'not_configured',message:'同期は未設定です。記録はこの端末に保存されます。'},{status:503,headers:{'Cache-Control':'no-store'}});}
export const POST=GET;
