import { supabaseAdmin } from './src/config/supabase.js';
import { checkDependencies } from './src/services/readiness.js';
import { ISSUE_PHOTOS_BUCKET } from './src/services/storageService.js';

if (!supabaseAdmin) throw new Error('Configure Supabase before checking deployment.');
const ready = await checkDependencies();
const { data, error } = await supabaseAdmin.storage.getBucket(ISSUE_PHOTOS_BUCKET);
const storage = !error && data?.public === false && Number(data.file_size_limit) === 5242880;
console.log('Report, dispatch and neighborhood alert tables:', ready ? 'OK' : 'unavailable');
console.log('Private 5 MB issue photo bucket:', storage ? 'OK' : 'unavailable or misconfigured');
if (!ready || !storage) process.exitCode = 1;
