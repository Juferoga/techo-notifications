import { DependencyError } from '../resilience/dependencyError.js';
import { postJson } from '../resilience/postJson.js';

const USER_QUERY = 'query FindUser($userId: String!) { user(userId: $userId) { email displayName } }';
const NOT_FOUND_PREFIX = 'Entity not found';
const EMAIL_ADDRESS = /^[^\s@,;:<>"()]+@[^\s@,;:<>"()]+$/;

export function createLldapDirectory({
  baseUrl,
  username,
  password,
  policy,
  fetchImpl = fetch,
  timeoutMs = 3000,
}) {
  const root = baseUrl.replace(/\/+$/, '');
  let session = null;

  const post = (path, body, headers) => postJson({
    dependency: 'lldap',
    url: `${root}${path}`,
    headers,
    body,
    fetchImpl,
    timeoutMs,
  });

  function openSession() {
    session ??= post('/auth/simple/login', { username, password })
      .then(({ token }) => token)
      .catch((error) => {
        session = null;
        throw error;
      });
    return session;
  }

  async function query(userId, canRenewSession = true) {
    const current = openSession();
    const token = await current;
    try {
      return await post(
        '/api/graphql',
        { query: USER_QUERY, variables: { userId } },
        { Authorization: `Bearer ${token}` },
      );
    } catch (error) {
      if (error.status !== 401 || !canRenewSession) {
        throw error;
      }
      if (session === current) {
        session = null;
      }
      return query(userId, false);
    }
  }

  return {
    async findUser(userId) {
      const { data, errors = [] } = await policy.execute(() => query(userId));
      if (errors.length > 0 && errors.every(({ message }) => message?.startsWith(NOT_FOUND_PREFIX))) {
        return null;
      }
      if (errors.length > 0 || !data?.user) {
        throw new DependencyError('lldap no pudo resolver la consulta', { transient: false });
      }
      const { email, displayName } = data.user;
      return {
        userId,
        name: displayName || userId,
        email: EMAIL_ADDRESS.test(email ?? '') ? email : null,
      };
    },
  };
}
