function escapeSql(value: string) {
	return value.replace(/'/g, "''");
}

export async function seedParticipant(name: string, phone: string) {
	const safeName = escapeSql(name);
	const safePhone = escapeSql(phone);

	const query = `INSERT INTO participants (name, phone, is_admin) VALUES ('${safeName}', '${safePhone}', 0);`;

	await Bun.$`wrangler d1 execute prod-secret-santa --local --command=${query}`;
}