import {createClient} from 'npm:@supabase/supabase-js@2.119.0';
Deno.serve(async req=>{
 if(req.method!=='POST')return Response.json({error:'Method not allowed'},{status:405});
 const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
 const {data:key,error:keyError}=await admin.rpc('finance_backup_key');
 if(keyError||!key||req.headers.get('x-backup-token')!==key)return Response.json({error:'Unauthorized'},{status:401});
 try{
 const {data:batch,error}=await admin.rpc('finance_backup_snapshot');if(error)throw error;
 if(batch?.version!==2||!Array.isArray(batch.users))throw Error('Invalid backup schema');
 const day=new Date().toISOString().slice(0,10);
 const bucket=admin.storage.from('finance-backups');
 for(const snapshot of batch.users){
 const folder=snapshot.owner_id;
 if(!/^[0-9a-f-]{36}$/i.test(folder)||['accounts','operations','monthly_budgets','account_deletion_backups'].some(k=>!Array.isArray(snapshot[k])||snapshot[k].some(r=>r.user_id!==folder)))throw Error('Backup isolation check failed');
 }
 const saved=await bucket.upload('all/'+day+'.json',JSON.stringify({...batch,exported_at:new Date().toISOString()}),{
   contentType:'application/json',upsert:true,
 });
 if(saved.error)throw saved.error;
 return Response.json({ok:true,date:day,users:batch.users.length});
 }catch{console.error('Financial backup failed');return Response.json({error:'Backup failed'},{status:500});}
});
