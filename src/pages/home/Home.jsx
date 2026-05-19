import { useEffect } from 'react'
import { replace, useNavigate } from 'react-router-dom'

const Home = () => {
  const navigate = useNavigate()
  useEffect(()=>{
    navigate('/portal', {replace:true})
  }, [navigate])
  return (
    <div>home</div>
  )
}

export default Home