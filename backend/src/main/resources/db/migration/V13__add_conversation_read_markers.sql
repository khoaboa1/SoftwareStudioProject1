-- SSP1-164: each participant's last-read message, for the unread message badge.
alter table conversations add column buyer_last_read_message_id bigint;
alter table conversations add column seller_last_read_message_id bigint;
-- Existing conversations start fully read, so the badge does not light up for old messages.
update conversations c
set buyer_last_read_message_id = (select max(m.id) from messages m where m.conversation_id = c.id),
seller_last_read_message_id = (select max(m.id) from messages m where m.conversation_id = c.id);
