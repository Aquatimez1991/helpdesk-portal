import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { SessionState } from './session-state';
@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionState);
  async blob(path:string):Promise<Blob> {
    try{return await firstValueFrom(this.http.get('/api'+path,{responseType:'blob'}));}
    catch(error){if(error instanceof HttpErrorResponse && error.status===401)this.session.user.set(null);throw new Error('No se pudo descargar el archivo. Comprueba la sesión y vuelve a intentarlo.');}
  }
  async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    try { return await firstValueFrom(this.http.request<T>(method, '/api' + path, { ...(body === undefined ? {} : { body }) })); }
    catch (error) {
      if (error instanceof HttpErrorResponse) {
        if (error.status === 401 && path !== '/auth/login') this.session.user.set(null);
        const message = error.error?.error?.message;
        throw new Error(typeof message === 'string' ? message : error.status === 0
          ? 'No se pudo conectar con el servidor. Comprueba que el backend esté ejecutándose.'
          : 'No se pudo completar la operación. Actualiza los datos e inténtalo nuevamente.');
      }
      throw error;
    }
  }
}
