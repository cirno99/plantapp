/**
 * Drizzle ORM 表结构定义（SQLite）
 */
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const meta = sqliteTable('meta', {
	key: text('key').primaryKey(),
	value: text('value').notNull()
});

export const gardenState = sqliteTable('garden_state', {
	id: integer('id').primaryKey(),
	json: text('json').notNull(),
	updatedAt: integer('updated_at').notNull()
});

export const species = sqliteTable(
	'species',
	{
		slug: text('slug').primaryKey(),
		name: text('name').notNull(),
		nameZh: text('name_zh').notNull(),
		genusZh: text('genus_zh').notNull(),
		scientificName: text('scientific_name').notNull(),
		category: text('category').notNull(),
		categoryZh: text('category_zh').notNull(),
		categoryGroup: text('category_group').notNull(),
		rarity: text('rarity').notNull(),
		colorLabel: text('color_label').notNull(),
		totalDays: integer('total_days').notNull(),
		indexJson: text('index_json').notNull(),
		detailJson: text('detail_json').notNull()
	},
	(t) => [
		index('idx_species_category').on(t.category),
		index('idx_species_rarity').on(t.rarity),
		index('idx_species_name_zh').on(t.nameZh)
	]
);
