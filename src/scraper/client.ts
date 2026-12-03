import axios, { type AxiosInstance } from 'axios';
import { wrapper } from 'axios-cookiejar-support';
import { CookieJar } from 'tough-cookie';

const FORM = {
  'Content-Type': 'application/x-www-form-urlencoded',
  'X-Requested-With': 'XMLHttpRequest',
};
const enc = (o: Record<string, string | number>) =>
  new URLSearchParams(Object.entries(o).map(([k, v]) => [k, String(v)])).toString();

export default class SourceClient {
  creds: { username?: string; password?: string };
  http: AxiosInstance;

  constructor({ baseURL, username, password }: { baseURL?: string; username?: string; password?: string }) {
    this.creds = { username, password };
    this.http = wrapper(
      axios.create({
        baseURL,
        jar: new CookieJar(),
        timeout: 10 * 60 * 1000,
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
      })
    );
  }

  async login(): Promise<void> {
    await this.http.get('/modern-login');
    const { data } = await this.http.post(
      '/modern-login',
      enc({ username: this.creds.username || '', password: this.creds.password || '', login_now: '' }),
      { headers: FORM }
    );
    if (!data || data.result !== true) {
      throw new Error(`Login failed: ${JSON.stringify(data).slice(0, 200)}`);
    }
  }

  // Pages through a DataTables server-side endpoint and returns every row.
  async fetchTable(path: string, pageSize = 500): Promise<{ rows: Record<string, unknown>[]; total: number }> {
    const rows: Record<string, unknown>[] = [];
    let total = Infinity;
    for (let start = 0, draw = 1; start < total; start += pageSize, draw++) {
      const body = {
        draw,
        start,
        length: pageSize,
        'order[0][column]': 0,
        'order[0][dir]': 'desc',
        'columns[0][data]': 'id',
        'search[value]': '',
        di_search: '',
        di_search_type: '',
        di_date_from: '',
        di_date_to: '',
      };
      const { data } = await this.http.post(`/${path}`, enc(body), { headers: FORM });
      if (typeof data !== 'object') {
        throw new Error(`${path}: unexpected non-JSON response (session expired?)`);
      }
      total = Number(data.iTotalDisplayRecords ?? data.iTotalRecords ?? data.recordsTotal ?? 0);
      const page = data.aaData || data.data || [];
      rows.push(...page);
      if (page.length === 0) break;
    }
    return { rows, total: Number.isFinite(total) ? total : rows.length };
  }

  async getHtml(pathWithQuery: string): Promise<string> {
    const { data } = await this.http.get(`/${pathWithQuery}`, { responseType: 'text' });
    return String(data);
  }
}
