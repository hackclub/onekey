import { redirect } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import { users } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import { getOnekeyOrder } from '$lib/server/onekey';
import { DEFAULT_BUILD } from '$lib/onekey-build';

export async function load({ locals }) {
	if (!locals.user) redirect(302, '/login');

	const [dbUser] = await db
		.select({ id: users.id })
		.from(users)
		.where(eq(users.hcaId, locals.user.sub))
		.limit(1);


	const order = dbUser ? await getOnekeyOrder(dbUser.id) : null;

	return {
		build: order?.build ?? DEFAULT_BUILD,
		hasOrder: !!order
	};
}
