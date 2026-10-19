import {syncHandlers} from '../../../lib/sync-http';
export const runtime='nodejs';
export const maxDuration=300;
export async function GET(request:Request){return syncHandlers().status(request);}
export async function POST(request:Request){return syncHandlers().sync(request);}
