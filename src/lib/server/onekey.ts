import { db } from './db';
import { shopItems, shopOrders } from './db/schema';
import { and, desc, eq, notInArray } from 'drizzle-orm';
import { parseBuild, type OnekeyBuild } from '$lib/onekey-build';


export const MACROPAD_NAME = 'onekey macropad';

export type OnekeyOrder = {
	id: number;
	status: string;
	createdAt: Date;
	build: OnekeyBuild;
};


export async function getOnekeyOrder(userId: string): Promise<OnekeyOrder | null> {
	const [row] = await db
		.select({
			id: shopOrders.id,
			status: shopOrders.status,
			createdAt: shopOrders.createdAt,
			selectedOptions: shopOrders.selectedOptions
		})
		.from(shopOrders)
		.innerJoin(shopItems, eq(shopOrders.itemId, shopItems.id))
		.where(
			and(
				eq(shopOrders.userId, userId),
				eq(shopItems.name, MACROPAD_NAME),
				notInArray(shopOrders.status, ['cancelled', 'refunded'])
			)
		)
		.orderBy(desc(shopOrders.createdAt))
		.limit(1);
	if (!row) return null;
	return {
		id: row.id,
		status: row.status,
		createdAt: row.createdAt,
		build: parseBuild(row.selectedOptions)
	};
}
