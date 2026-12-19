"""Refresh the static Waves library with TMDB_API_KEY set in the environment."""
import os, json, subprocess, concurrent.futures
key=os.environ['TMDB_API_KEY']
os.makedirs('public/art',exist_ok=True)
def fetch(path):
    url='https://api.themoviedb.org/3/'+path+('&' if '?' in path else '?')+'api_key='+key
    try:return json.loads(subprocess.check_output(['curl','--max-time','20','-fsL',url]))
    except Exception:return {}
def image(path,size,name):
    if not path:return ''
    target='public/art/'+str(name)+os.path.splitext(path)[1]
    if not os.path.exists(target):subprocess.run(['curl','-fsL','--max-time','25','--retry','1','https://image.tmdb.org/t/p/'+size+path,'-o',target])
    return target[6:] if os.path.exists(target) else ''
features=['movie/693134','tv/100088','movie/157336','movie/414906','tv/106379']
picks=['movie/533535','tv/94997','movie/76600','tv/106379','movie/414906','movie/1184918','movie/27205','tv/1396','movie/872585','tv/66732','movie/569094','tv/60059']
feeds=['trending/all/week','movie/popular','tv/popular','discover/tv?with_genres=16&with_original_language=ja','movie/top_rated','tv/top_rated']
with concurrent.futures.ThreadPoolExecutor(10) as pool:
    rows=list(pool.map(fetch,features+picks+feeds))
    entries={}; genres={}; groups=[]
    for route,row in zip(features+picks+feeds,rows):
        group=[]
        for x in row.get('results',[row]):
            if not x.get('poster_path') or x.get('adult'):continue
            kind='movie' if x.get('title') else 'tv'; id=kind+'/'+str(x['id']); group.append(id)
            genres.update({g['id']:g['name'] for g in x.get('genres',[])})
            if id not in entries:entries[id]=dict(id=id,title=x.get('title') or x.get('name'),year=(x.get('release_date') or x.get('first_air_date') or '')[:4],rating=round(x.get('vote_average',0),1),genres=x.get('genre_ids',[g['id'] for g in x.get('genres',[])]),runtime=x.get('runtime'),overview=x.get('overview'),poster=x['poster_path'],backdrop=x.get('backdrop_path'))
        if route in feeds:groups.append(group)
    def download(x):
        name=x['id'].replace('/',''); x['poster']=image(x['poster'],'w500',name)
        if x['id'] in features:
            if x['id']==features[0]:x['backdrop']=[p['file_path'] for p in fetch(features[0]+'/images')['backdrops'] if not p['iso_639_1']][2]
            x['backdrop']=image(x['backdrop'],'original' if x['id']==features[0] else 'w1280',name+'bg')
        elif x['backdrop']:x['backdrop']='https://image.tmdb.org/t/p/w780'+x['backdrop']
    list(pool.map(download,entries.values()))
    image([p['file_path'] for p in fetch(features[0]+'/images')['logos'] if p['iso_639_1']=='en'][1],'original','dune')
    print('Features:',[(i,entries.get(i,{}).get('backdrop')) for i in features]);print('Groups:',list(map(len,groups)))
    entries={i:x for i,x in entries.items() if x['poster']}
    print('Total:',len(entries))
    json.dump(dict(entries=entries,features=features,picks=picks,groups=groups,genres=genres),open('src/catalog.json','w'))
