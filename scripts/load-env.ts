// Import first in scripts that use src/lib/prisma: ES imports run before the
// importing module's body, so env must be loaded by a module of its own.
import { config } from 'dotenv'

config({ path: '.env.local' })
config()
