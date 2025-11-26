import { z } from "zod";

export default z.string().regex(/^\+[1-9]\d{1,14}$/).describe("Phone number in E.164 format, e.g., +1234567890");