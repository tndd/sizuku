import {syncHandlers} from '../../../../lib/sync-http';
export const runtime='nodejs';
export async function POST(request:Request){return syncHandlers().session(request);}
export async function DELETE(request:Request){return syncHandlers().logout(request);}
