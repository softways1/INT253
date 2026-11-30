import json
import time
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.contrib.auth import get_user_model


def hospital_group_name(hospital_id):
    return f'triage_hospital_{hospital_id}'


@database_sync_to_async
def _get_hospital_id_by_token(token):
    User = get_user_model()
    user = User.objects.filter(public_queue_token=token, is_active=True).only('id').first()
    return user.id if user else None


class TriageConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.group_name = None
        self.is_public_token_feed = False
        token = self.scope.get('url_route', {}).get('kwargs', {}).get('token')

        if token:
            hospital_id = await _get_hospital_id_by_token(token)
            if not hospital_id:
                await self.close(code=4404)
                return
            self.group_name = hospital_group_name(hospital_id)
            self.is_public_token_feed = True
        else:
            user = self.scope.get('user')
            if not user or not user.is_authenticated or not getattr(user, 'is_email_verified', False):
                await self.close(code=4401)
                return
            self.group_name = hospital_group_name(user.id)

        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        if getattr(self, 'group_name', None):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def receive(self, text_data=None, bytes_data=None):
        if not text_data:
            return
        try:
            payload = json.loads(text_data)
        except json.JSONDecodeError:
            return

        if payload.get('event') == 'request_queue_sync':
            await self.send(text_data=json.dumps({
                'event': 'sync_acknowledged',
                'data': {'timestamp': int(time.time() * 1000)},
            }))

    async def triage_broadcast(self, event):
        data = event['data']
        if self.is_public_token_feed and isinstance(data, dict) and 'patientName' in data and not data.get('deleted'):
            data = {
                '_id': data.get('_id'),
                'id': data.get('id'),
                'tokenCode': data.get('tokenCode'),
                'patientName': data.get('patientName'),
                'triageScore': data.get('triageScore'),
                'priorityLevel': data.get('priorityLevel'),
                'status': data.get('status'),
                'createdAt': data.get('createdAt'),
                'updatedAt': data.get('updatedAt'),
            }
        await self.send(text_data=json.dumps({
            'event': event['event_name'],
            'data': data,
        }))
