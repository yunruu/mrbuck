// Frozen synthetic inputs. The worker sends descriptions only to the local model.
export const labels = ['food', 'transport', 'shopping', 'utilities']
export const rows = [
  'Kopi stall','MRT fare','Shoe shop','Water bill',
  'Hawker lunch','City bus','Book shop','Electricity bill',
  'Dinner cafe','Taxi fare','Clothing store','Gas bill',
  'Bakery snack','Train ticket','Toy store','Broadband bill',
  'Noodle bar','Airport shuttle','Furniture store','Phone bill'
].map((description,id) => ({id,description,expected:labels[id%4]}))
export const facts = {budget:5000, spent:3000, remaining:2000}
export const settings = {do_sample:false,max_new_tokens:192}
export const markers = ['synthetic-record','synthetic-backup']
export const known = 'Reply with the digit 7 only.'
