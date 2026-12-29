import {copy, offlineMessage, type Message} from '../copy/copy';
import {isOffline} from '../features/types';

export const errorMessage = (e: unknown): Message => (isOffline(e) ? offlineMessage : copy.errors.server);
