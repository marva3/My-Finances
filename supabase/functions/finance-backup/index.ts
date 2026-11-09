import {createClient} from 'npm:@supabase/supabase-js@2.119.0';
Deno.serve(async req=>{
 if(req.method!=='POST')return Response.json({error:'Method not allowed'},{status:405});
 const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
 const {data:key,error:keyError}=await admin.rpc('finance_backup_key');
 if(keyError||!key||req.headers.get('x-backup-token')!==key)return Response.json({error:'Unauthorized'},{status:401});
 try{
 const {data:snapshot,error}=await admin.rpc('finance_backup_snapshot');if(error)throw error;
 if(!snapshot.owner_id)return Response.json({ok:true,skipped:'No owner yet'});
 const day=new Date().toISOString().slice(0,10),folder=snapshot.owner_id;
 const bucket=admin.storage.from('finance-backups');
 const saved=await bucket.upload(folder+'/'+day+'.json',JSON.stringify(snapshot),{contentType:'application/json',upsert:true});if(saved.error)throw saved.error;
 const {data:files,error:listError}=await bucket.list(folder,{limit:1000});if(listError)throw listError;
 const cutoff=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
 const old=files.filter(f=>/^\d{4}-\d{2}-\d{2}\.json$/.test(f.name)&&f.name.slice(0,10)<cutoff).map(f=>folder+'/'+f.name);
 if(old.length){const {error}=await bucket.remove(old);if(error)throw error;}
 return Response.json({ok:true,date:day});
 }catch(e){console.error('Backup failed',e?.message);return Response.json({error:'Backup failed'},{status:500});}
});
