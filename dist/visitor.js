import { ipFrom } from './policy.js';
export async function visitorOf(req, header, isVisitor) {
    const visiting = isVisitor !== undefined ? (await isVisitor(req)) === true : await defaultIsVisitor(req);
    if (!visiting)
        return null;
    return { network: ipFrom(req.headers, header) };
}
async function defaultIsVisitor(req) {
    if (req.payloadAPI === 'local')
        return false;
    const slug = req.user?.collection;
    if (typeof slug !== 'string')
        return true;
    const adminAccess = req.payload?.collections?.[slug]?.config?.access?.admin;
    if (typeof adminAccess === 'function') {
        try {
            return !(await adminAccess({ req }));
        }
        catch {
            return true;
        }
    }
    return slug !== req.payload?.config?.admin?.user;
}
