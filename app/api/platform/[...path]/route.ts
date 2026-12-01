import { platform } from '../../../../lib/server/service';
export const runtime='nodejs';
export const dynamic='force-dynamic';
async function handler(request:Request,{params}:{params:Promise<{path:string[]}>}){const {path}=await params;const response=await platform(request,path);response.headers.set('Cache-Control','no-store');response.headers.set('X-Content-Type-Options','nosniff');return response;}
export const GET=handler;export const POST=handler;export const PATCH=handler;
